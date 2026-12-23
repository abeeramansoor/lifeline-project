import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { Donation } from '../src/models/Donation.js';
import { DonorProfile } from '../src/models/DonorProfile.js';
import { Notification } from '../src/models/Notification.js';
import { User } from '../src/models/User.js';

const fixturePolicy = {
  version: 'synthetic-reminder-policy',
  intervalDays: 3,
  reminderDaysAfterDonation: 4,
  countUnconfirmed: false,
};
process.env.APPROVED_DONATION_COOLDOWN = JSON.stringify(fixturePolicy);

const { app } = await import('../src/app.js');
const { config } = await import('../src/config/env.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { pakistanDateOnly } = await import('../src/services/donationService.js');
const { issueSessionToken, sessionCookieName } = await import('../src/utils/sessionToken.js');

function daysAgo(days) {
  const date = new Date(`${pakistanDateOnly()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

test('claims private in-app reminders once using the approved timing and latest eligible donation', async (t) => {
  const dbName = `lifedrop_reminder_${randomUUID()}`;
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
  await Promise.all([
    User.createIndexes(),
    DonorProfile.createIndexes(),
    Donation.createIndexes(),
    Notification.createIndexes(),
  ]);

  const password = 'Synthetic donor reminder password';
  const passwordHash = await bcrypt.hash(password, 12);
  const [admin, owner, other, requester] = await User.create([
    { phone: '03110005001', passwordHash, roles: ['admin'] },
    { phone: '03110005002', passwordHash, roles: ['donor'] },
    { phone: '03110005003', passwordHash, roles: ['donor', 'requester'] },
    { phone: '03110005004', passwordHash, roles: ['requester'] },
  ]);
  const [ownerProfile, otherProfile] = await DonorProfile.create([owner, other].map((user) => ({
    userId: user._id, bloodGroup: 'O-', city: 'Fixture City', area: 'Fixture Area',
  })));
  const ownerDonation = await Donation.create({
    donorId: ownerProfile._id, donationDate: daysAgo(4), place: 'Fixture centre', confirmationStatus: 'confirmed',
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const settingsPath = '/admin/settings/donation-cooldown';
  const claimPath = '/donors/me/cooldown-reminder/claim';

  async function call(path, { user, cookie, method = 'POST', body, origin = config.APP_ORIGIN } = {}) {
    const headers = { Origin: origin };
    if (user) headers.Cookie = `${sessionCookieName}=${issueSessionToken(user.id)}`;
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, headers: response.headers, json: await response.json() };
  }

  async function activate(version, enabled = true) {
    const body = enabled ? { enabled, version, confirm: true } : { enabled, confirm: true };
    const result = await call(settingsPath, { method: 'PUT', user: admin, body });
    assert.equal(result.status, 200);
  }

  const noReminder = { reminder: null };
  const due = { reminder: { kind: 'donationCooldownReminder' } };

  await t.test('suppresses delivery when no approved reminder timing is active', async () => {
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, noReminder);
    const { reminderDaysAfterDonation: _offset, ...cooldownOnly } = fixturePolicy;
    config.APPROVED_DONATION_COOLDOWN = cooldownOnly;
    await activate(cooldownOnly.version);
    assert.equal((await call('/donors/me/cooldown', { method: 'GET', user: owner })).json.data.cooldown.status, 'cooldown_elapsed');
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, noReminder);
    config.APPROVED_DONATION_COOLDOWN = fixturePolicy;
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, noReminder);
    assert.equal(await Notification.countDocuments(), 0);
    await activate(fixturePolicy.version);
  });

  await t.test('waits until the configured Pakistan date and returns the due banner only to its owner', async () => {
    await Donation.updateOne({ _id: ownerDonation._id }, { donationDate: daysAgo(3) });
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, noReminder);
    assert.equal((await call(claimPath)).status, 401);
    assert.equal((await call(claimPath, { user: requester })).status, 403);
    assert.equal((await call(claimPath, { user: owner, origin: 'https://unrelated.example.test' })).status, 403);
    assert.equal((await call(claimPath + '?userId=' + owner.id, { user: other })).status, 400);
    assert.equal((await call(claimPath, { user: other, body: { donationId: ownerDonation.id } })).status, 400);
    assert.deepEqual((await call(claimPath, { user: other })).json.data, noReminder);

    await Donation.updateOne({ _id: ownerDonation._id }, { donationDate: daysAgo(4) });
    const claims = await Promise.all([call(claimPath, { user: owner }), call(claimPath, { user: owner })]);
    assert.deepEqual(claims.map(({ status }) => status), [200, 200]);
    assert.equal(claims.filter(({ json }) => json.data.reminder !== null).length, 1);
    assert.deepEqual(claims.find(({ json }) => json.data.reminder !== null).json.data, due);
    assert.ok(claims.every(({ headers }) => headers.get('cache-control') === 'no-store'));
    assert.equal(await Notification.countDocuments({
      recipientId: owner._id, donationId: ownerDonation._id, policyVersion: fixturePolicy.version,
    }), 1);
  });

  await t.test('deduplicates subsequent visits and a new sign-in without changing other accounts', async () => {
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, noReminder);
    const login = await call('/auth/login', { body: { phone: owner.phone, password } });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.deepEqual((await call(claimPath, { cookie })).json.data, noReminder);
    assert.deepEqual((await call(claimPath, { user: other })).json.data, noReminder);
  });

  await t.test('lets a newer qualifying donation supersede an older due date', async () => {
    const [old, recent] = await Donation.create([
      { donorId: otherProfile.id, donationDate: daysAgo(8), place: 'Fixture centre', confirmationStatus: 'confirmed' },
      { donorId: otherProfile.id, donationDate: daysAgo(3), place: 'Fixture centre', confirmationStatus: 'confirmed' },
    ]);
    assert.deepEqual((await call(claimPath, { user: other })).json.data, noReminder);
    await Donation.updateOne({ _id: recent._id }, { donationDate: daysAgo(4) });
    await Donation.create({
      donorId: otherProfile.id, donationDate: daysAgo(1), place: 'Fixture centre', confirmationStatus: 'unconfirmed',
    });
    assert.deepEqual((await call(claimPath, { user: other })).json.data, due);
    assert.equal(await Notification.countDocuments({ donationId: old.id }), 0);
    assert.equal(await Notification.countDocuments({ donationId: recent.id }), 1);

    const updatedPolicy = { ...fixturePolicy, version: 'synthetic-opt-in', countUnconfirmed: true };
    config.APPROVED_DONATION_COOLDOWN = updatedPolicy;
    assert.deepEqual((await call(claimPath, { user: other })).json.data, noReminder);
    await activate(updatedPolicy.version);
    assert.deepEqual((await call(claimPath, { user: other })).json.data, noReminder);
    assert.equal(await Notification.countDocuments({ recipientId: other.id }), 1);
  });

  await t.test('can issue a reminder once for a separately approved policy version', async () => {
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, due);
    assert.equal(await Notification.countDocuments({ recipientId: owner.id, donationId: ownerDonation.id }), 2);
    await activate('synthetic-opt-in', false);
    assert.deepEqual((await call(claimPath, { user: owner })).json.data, noReminder);
  });
});
