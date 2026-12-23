import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { AppSetting } from '../src/models/AppSetting.js';
import { AuditLog, cooldownAction } from '../src/models/AuditLog.js';
import { Donation } from '../src/models/Donation.js';
import { DonorProfile } from '../src/models/DonorProfile.js';
import { User } from '../src/models/User.js';

const fixturePolicy = { version: 'synthetic-test-only', intervalDays: 3, countUnconfirmed: false };
process.env.PILOT_LOCATIONS = JSON.stringify([{ city: 'Fixture City', areas: ['Fixture Area'] }]);
process.env.APPROVED_DONATION_COOLDOWN = JSON.stringify(fixturePolicy);

const { app } = await import('../src/app.js');
const { config } = await import('../src/config/env.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { calculateDonorCooldown } = await import('../src/services/donorCooldownService.js');
const { pakistanDateOnly } = await import('../src/services/donationService.js');
const { issueSessionToken, sessionCookieName } = await import('../src/utils/sessionToken.js');

function record(date, confirmationStatus = 'confirmed') {
  return { donationDate: new Date(`${date}T00:00:00Z`), confirmationStatus };
}

test('cooldown calculation uses the latest qualifying record and the exact calendar boundary', () => {
  const today = '2024-03-02';
  const records = [record('2024-02-20'), record('2024-02-28'), record('2024-03-01', 'unconfirmed')];
  assert.equal(calculateDonorCooldown([], null, today).status, 'not_configured');
  assert.equal(calculateDonorCooldown([], fixturePolicy, today).status, 'no_qualifying_donation');
  assert.equal(calculateDonorCooldown([records[2]], fixturePolicy, today).nextEligibleDate, null);
  assert.equal(calculateDonorCooldown(records, fixturePolicy, '2024-03-01').status, 'cooldown_active');
  assert.equal(calculateDonorCooldown(records, fixturePolicy, today).status, 'cooldown_elapsed');
  assert.equal(calculateDonorCooldown(records, fixturePolicy, '2024-03-03').status, 'cooldown_elapsed');
  assert.equal(calculateDonorCooldown(records, fixturePolicy, today).nextEligibleDate, '2024-03-02');
  assert.equal(calculateDonorCooldown(records, { ...fixturePolicy, countUnconfirmed: true }, today).nextEligibleDate, '2024-03-04');
  assert.equal(calculateDonorCooldown([record('2024-12-30')], fixturePolicy, '2025-01-01').nextEligibleDate, '2025-01-02');
  const beforeMidnight = pakistanDateOnly(new Date('2024-03-01T18:59:59.999Z'));
  const atMidnight = pakistanDateOnly(new Date('2024-03-01T19:00:00.000Z'));
  assert.equal(calculateDonorCooldown(records, fixturePolicy, beforeMidnight).status, 'cooldown_active');
  assert.equal(calculateDonorCooldown(records, fixturePolicy, atMidnight).status, 'cooldown_elapsed');
  assert.equal(calculateDonorCooldown([record('2024-03-03')], fixturePolicy, today).status, 'no_qualifying_donation');
});

test('admin controls activation and donors receive only the shared private cooldown result', async (t) => {
  const dbName = `lifedrop_cooldown_${randomUUID()}`;
  await connectDatabase(config.MONGODB_URI, { dbName });
  assert.equal(mongoose.connection.name, dbName);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await mongoose.connection.dropDatabase();
    } finally {
      await disconnectDatabase();
    }
  });
  await once(server, 'listening');
  await Promise.all([User.createIndexes(), DonorProfile.createIndexes(), Donation.createIndexes()]);

  const passwordHash = '$2b$12$' + 'A'.repeat(53);
  const [admin, donor, other] = await User.create([
    { phone: '03110004001', passwordHash, roles: ['admin'] },
    { phone: '03110004002', passwordHash, roles: ['donor'] },
    { phone: '03110004003', passwordHash, roles: ['donor'] },
  ]);
  const profile = await DonorProfile.create({
    userId: donor.id, bloodGroup: 'O-', city: 'Fixture City', area: 'Fixture Area',
  });
  const donation = await Donation.create({
    donationDate: new Date('2024-02-28T00:00:00Z'), donorId: profile.id, place: 'Synthetic centre',
    confirmationStatus: 'confirmed',
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const settingsPath = '/admin/settings/donation-cooldown';
  const donorPath = '/donors/me/cooldown';
  const activate = { enabled: true, version: fixturePolicy.version, confirm: true };

  async function call(path, { user, method = 'GET', body } = {}) {
    const headers = { Origin: config.APP_ORIGIN };
    if (user) headers.Cookie = `${sessionCookieName}=${issueSessionToken(user.id)}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json(), cache: response.headers.get('cache-control') };
  }

  assert.equal((await call(donorPath)).status, 401);
  const initial = await call(donorPath, { user: donor });
  assert.equal(initial.json.data.cooldown.status, 'not_configured');
  assert.equal(initial.json.data.cooldown.nextEligibleDate, null);
  assert.equal(initial.cache, 'no-store');

  assert.equal((await call(settingsPath)).status, 401);
  assert.equal((await call(settingsPath, { user: donor })).status, 403);
  assert.equal((await call(settingsPath, { method: 'PUT', user: donor, body: activate })).status, 403);
  assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: { ...activate, changedBy: other.id } })).status, 400);
  assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: { ...activate, intervalDays: 7 } })).status, 400);
  assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: { ...activate, confirm: false } })).status, 400);
  assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: { ...activate, version: 'not-reviewed' } })).status, 409);
  assert.equal(await AppSetting.countDocuments(), 0);

  delete config.APPROVED_DONATION_COOLDOWN;
  assert.deepEqual((await call(settingsPath, { user: admin })).json.data, { setting: null, approvedPolicy: null });
  assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: activate })).status, 409);
  config.APPROVED_DONATION_COOLDOWN = fixturePolicy;

  assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: {
    ...activate, reviewedPolicy: { ...fixturePolicy, intervalDays: 4 },
  } })).status, 409);
  assert.equal(await AuditLog.countDocuments(), 0);

  const saved = await call(settingsPath, { method: 'PUT', user: admin, body: activate });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.data.setting.changedBy, admin.id);
  assert.equal(saved.json.data.setting.active, true);
  const metadata = (await call(settingsPath, { user: admin })).json.data.setting;
  assert.deepEqual(metadata, saved.json.data.setting);

  const own = (await call(donorPath, { user: donor })).json.data.cooldown;
  assert.equal(own.nextEligibleDate, '2024-03-02');
  assert.deepEqual(own, calculateDonorCooldown([donation], own.policy, own.asOfDate));
  assert.doesNotMatch(JSON.stringify(own), /Synthetic centre|donorId|changedBy/);
  assert.equal((await call(donorPath + '?userId=' + donor.id, { user: other })).status, 400);
  assert.equal((await call(donorPath, { user: other })).json.data.cooldown.status, 'no_qualifying_donation');

  config.APPROVED_DONATION_COOLDOWN = { ...fixturePolicy, countUnconfirmed: true };
  assert.equal((await call(donorPath, { user: donor })).json.data.cooldown.status, 'not_configured');
  config.APPROVED_DONATION_COOLDOWN = fixturePolicy;

  const disabled = await call(settingsPath, { method: 'PUT', user: admin, body: { enabled: false, confirm: true } });
  assert.equal(disabled.status, 200);
  assert.equal(disabled.json.data.setting.active, false);
  assert.equal((await call(donorPath, { user: donor })).json.data.cooldown.status, 'not_configured');
  const audit = await AppSetting.findById('donationCooldown').select('+history').lean();
  assert.deepEqual(audit.history.map(({ enabled, changedBy }) => [enabled, changedBy.toString()]), [
    [true, admin.id], [false, admin.id],
  ]);
  const entries = await AuditLog.find({ action: cooldownAction }).sort({ _id: 1 }).lean();
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map(({ cooldownChange }) => cooldownChange), [
    { previousValue: null, newValue: { enabled: true, policy: fixturePolicy } },
    { previousValue: { enabled: true, policy: fixturePolicy }, newValue: { enabled: false, policy: fixturePolicy } },
  ]);
  assert.ok(entries.every((entry) => String(entry.actorId) === admin.id && entry.settingKey === 'donationCooldown' && entry.resourceType === 'AppSetting'
    && entry.createdAt instanceof Date && entry.outcome.status === 'complete'));
  assert.equal(entries[0].createdAt.toISOString(), saved.json.data.setting.changedAt);

  await t.test('a new approved interval updates donor profile and search using the original donation on the boundary', async () => {
    await DonorProfile.updateOne({ _id: profile.id }, { visibility: 'public' });
    const today = pakistanDateOnly();
    const boundary = new Date(today + 'T00:00:00Z');
    boundary.setUTCDate(boundary.getUTCDate() - fixturePolicy.intervalDays);
    // Reuse the same stored record across both policy versions.
    await Donation.updateOne({ _id: donation.id }, { donationDate: boundary });
    const old = await call(settingsPath, { method: 'PUT', user: admin, body: { ...activate, reviewedPolicy: fixturePolicy } });
    assert.equal(old.status, 200);
    const first = (await call(donorPath, { user: donor })).json.data.cooldown;
    assert.equal(first.nextEligibleDate, today);
    assert.equal(first.status, 'cooldown_elapsed');
    assert.equal((await call('/donors/search')).json.data.pagination.totalResults, 1);

    const replacement = { ...fixturePolicy, version: 'synthetic-test-replacement', intervalDays: fixturePolicy.intervalDays + 1 };
    config.APPROVED_DONATION_COOLDOWN = replacement;
    try {
      assert.equal((await call('/donors/search')).json.data.status, 'policy_not_configured');
      const updated = await call(settingsPath, { method: 'PUT', user: admin, body: {
        ...activate, version: replacement.version, reviewedPolicy: replacement,
      } });
      assert.equal(updated.status, 200);
      const current = (await call(donorPath, { user: donor })).json.data.cooldown;
      assert.equal(current.status, 'cooldown_active');
      const existing = await Donation.findById(donation.id);
      assert.equal(existing.donationDate.toISOString(), boundary.toISOString());
      assert.deepEqual(current, calculateDonorCooldown([existing], current.policy, current.asOfDate));
      const search = (await call('/donors/search')).json.data;
      assert.equal(search.status, 'ready');
      assert.equal(search.pagination.totalResults, 0);
      const latest = await AuditLog.findOne({ action: cooldownAction }).sort({ _id: -1 }).lean();
      assert.deepEqual(latest.cooldownChange.previousValue.policy, fixturePolicy);
      assert.deepEqual(latest.cooldownChange.newValue.policy, replacement);
    } finally {
      config.APPROVED_DONATION_COOLDOWN = fixturePolicy;
    }
  });

  await t.test('requires a durable audit intent and finalizes it on retry without a second change', async (context) => {
    const log = context.mock.method(console, 'error', () => {});
    const before = (await call(settingsPath, { user: admin })).json.data.setting;
    const denyAudit = context.mock.method(AuditLog, 'create', async () => { throw new Error('Synthetic audit creation failure'); });
    assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: activate })).status, 500);
    assert.deepEqual((await call(settingsPath, { user: admin })).json.data.setting, before);
    denyAudit.mock.restore();

    const updateOne = AuditLog.updateOne.bind(AuditLog);
    const failSecond = context.mock.method(AuditLog, 'updateOne', async (filter, update) => {
      if ((await AuditLog.findById(filter._id)).outcome.status === 'processing') {
        throw new Error('Synthetic audit completion failure');
      }
      return updateOne(filter, update);
    });
    assert.equal((await call(settingsPath, { method: 'PUT', user: admin, body: activate })).status, 500);
    failSecond.mock.restore();
    const interrupted = await AppSetting.findById('donationCooldown').select('+auditId +history');
    assert.equal((await AuditLog.findById(interrupted.auditId)).outcome.status, 'processing');
    const replay = await call(settingsPath, { method: 'PUT', user: admin, body: activate });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.data.setting.active, true);
    assert.equal((await AppSetting.findById('donationCooldown').select('+history')).history.length, interrupted.history.length);
    assert.equal((await AuditLog.findById(interrupted.auditId)).outcome.status, 'complete');
    assert.equal(log.mock.callCount(), 2);
  });
});
