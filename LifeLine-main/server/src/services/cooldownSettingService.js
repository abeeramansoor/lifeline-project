import { config } from '../config/env.js';
import { AppSetting } from '../models/AppSetting.js';
import { cooldownAction } from '../models/AuditLog.js';
import { RequestError } from '../utils/RequestError.js';
import { beginAudit, finishAudit } from './auditService.js';

const settingId = 'donationCooldown';

function matchesPolicy(policy, approved) {
  return policy?.version === approved.version && policy.intervalDays === approved.intervalDays &&
    policy.countUnconfirmed === approved.countUnconfirmed &&
    policy.reminderDaysAfterDonation === approved.reminderDaysAfterDonation;
}

function activePolicy(setting) {
  const approved = config.APPROVED_DONATION_COOLDOWN;
  if (!setting?.enabled || !approved || !matchesPolicy(setting.policy, approved)) return null;
  return { ...approved, changedAt: setting.changedAt };
}

function summarize(setting) {
  if (!setting) return null;
  const { enabled, policy, changedBy, changedAt } = setting;
  return { enabled, policy, changedBy, changedAt, active: activePolicy(setting) !== null };
}

export async function readCooldownSetting() {
  const setting = await AppSetting.findById(settingId).lean();
  return {
    setting: summarize(setting),
    approvedPolicy: config.APPROVED_DONATION_COOLDOWN ?? null,
  };
}

export async function readActiveCooldownPolicy() {
  return activePolicy(await AppSetting.findById(settingId).lean());
}

function changedSettingError() {
  return new RequestError(409, 'The cooldown setting changed. Reload it and try again.');
}

export async function changeCooldownSetting(actorId, input) {
  const previous = await AppSetting.findById(settingId).select('+auditId').lean();
  const approved = config.APPROVED_DONATION_COOLDOWN;
  if (input.enabled && (!approved || input.version !== approved.version ||
      (input.reviewedPolicy && !matchesPolicy(input.reviewedPolicy, approved)))) {
    throw new RequestError(409, 'The requested cooldown policy is not approved for activation.');
  }

  // Finalize the prior applied audit before attempting another change on standalone MongoDB.
  if (previous?.auditId) await finishAudit(previous.auditId, 'complete');
  if (input.enabled ? activePolicy(previous) : !previous?.enabled) return summarize(previous);

  const policy = input.enabled ? approved : previous.policy;
  const newValue = { enabled: input.enabled, policy };
  const changedAt = new Date();
  const audit = await beginAudit({
    actorId, action: cooldownAction, settingKey: settingId, createdAt: changedAt,
    cooldownChange: {
      previousValue: previous ? { enabled: previous.enabled, policy: previous.policy } : null,
      newValue,
    },
  });
  const change = { ...newValue, changedBy: actorId, changedAt };
  let setting;
  try {
    setting = await AppSetting.findOneAndUpdate(
      { _id: settingId, revision: previous?.revision ?? { $exists: false } },
      { $set: { ...change, auditId: audit._id }, $push: { history: change }, $inc: { revision: 1 } },
      { upsert: !previous, returnDocument: 'after', runValidators: true },
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    await finishAudit(audit._id, 'conflict');
    throw changedSettingError();
  }

  await finishAudit(audit._id, setting ? 'complete' : 'conflict');
  if (!setting) throw changedSettingError();
  return summarize(setting);
}
