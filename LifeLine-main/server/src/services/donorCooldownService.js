import { Donation } from '../models/Donation.js';
import { readActiveCooldownPolicy } from './cooldownSettingService.js';
import { pakistanDateOnly } from './donationService.js';
import { findOwnProfile } from './donorProfileService.js';

function addCalendarDays(date, days) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return Number.isFinite(next.getTime()) && next.getUTCFullYear() <= 9999
    ? next.toISOString().slice(0, 10) : null;
}

function evaluateDonorCooldown(donations, policy, today) {
  const unavailable = { status: 'not_configured', nextEligibleDate: null, policy: null, asOfDate: today };
  if (!policy) return { cooldown: unavailable };

  let latest;
  let latestDate;
  for (const record of donations) {
    const qualifies = record.confirmationStatus === 'confirmed' ||
      (policy.countUnconfirmed && record.confirmationStatus === 'unconfirmed');
    if (!qualifies || !(record.donationDate instanceof Date) || !Number.isFinite(record.donationDate.getTime())) continue;

    const date = record.donationDate.toISOString().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && (!latestDate || date > latestDate)) {
      latest = record;
      latestDate = date;
    }
  }

  if (!latest) {
    return { cooldown: { status: 'no_qualifying_donation', nextEligibleDate: null, policy, asOfDate: today } };
  }

  const nextEligibleDate = addCalendarDays(latestDate, policy.intervalDays);
  if (!nextEligibleDate) return { cooldown: unavailable };

  return {
    cooldown: {
      status: today < nextEligibleDate ? 'cooldown_active' : 'cooldown_elapsed',
      nextEligibleDate,
      policy,
      asOfDate: today,
    },
    donationId: latest._id,
    reminderDate: policy.reminderDaysAfterDonation
      ? addCalendarDays(latestDate, policy.reminderDaysAfterDonation) : null,
  };
}

export function calculateDonorCooldown(donations, policy, today = pakistanDateOnly()) {
  return evaluateDonorCooldown(donations, policy, today).cooldown;
}

async function readOwnCooldown(userId) {
  const policy = await readActiveCooldownPolicy();
  const today = pakistanDateOnly();
  if (!policy) return evaluateDonorCooldown([], null, today);

  const profile = await findOwnProfile(userId);
  const records = profile ? await Donation.find({ donorId: profile._id })
    .sort({ donationDate: -1, _id: -1 }).select('donationDate confirmationStatus').lean() : [];
  return evaluateDonorCooldown(records, policy, today);
}

export async function getOwnCooldown(userId) {
  return (await readOwnCooldown(userId)).cooldown;
}

export async function findOwnDueCooldownReminder(userId) {
  const { cooldown, donationId, reminderDate } = await readOwnCooldown(userId);
  if (!donationId || !reminderDate || reminderDate > cooldown.asOfDate) return null;
  return { donationId, policyVersion: cooldown.policy.version };
}
