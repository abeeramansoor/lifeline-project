import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { DonorProfile } from '../src/models/DonorProfile.js';
import { User } from '../src/models/User.js';

const locations = [{ city: 'Fixture City', areas: ['Fixture North', 'Fixture South'] }];

test('unconfigured pilot data prevents location-dependent creation', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createOwnProfile, donorOptions } from './src/services/donorProfileService.js';
    assert.deepEqual(donorOptions().locations, []);
    await assert.rejects(createOwnProfile('000000000000000000000001', {
      bloodGroup: 'A+', city: 'Fixture City', area: 'Fixture North',
    }), { status: 503 });
  `], { env: { ...process.env, PILOT_LOCATIONS: '[]' }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('donor profiles enforce ownership, roles, approved locations, and privacy', async (t) => {
  process.env.PILOT_LOCATIONS = JSON.stringify(locations);
  const { config } = await import('../src/config/env.js');
  const { issueSessionToken, sessionCookieName } = await import('../src/utils/sessionToken.js');
  const { app } = await import('../src/app.js');
  const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
  const { isCompleteDonorProfile, publicDonorFields } = await import('../src/services/donorProfileService.js');

  const dbName = `lifedrop_donor_test_${randomUUID()}`;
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
  await Promise.all([User.createIndexes(), DonorProfile.createIndexes()]);

  const passwordHash = '$2b$12$' + 'A'.repeat(53);
  const [owner, other, requester] = await User.create([
    { phone: '03110002001', email: 'fixture@example.test', passwordHash, roles: ['donor', 'requester'] },
    { phone: '03110002002', passwordHash, roles: ['donor'] },
    { phone: '03110002003', passwordHash, roles: ['requester'] },
  ]);
  const base = `http://127.0.0.1:${server.address().port}/api/donors`;
  const initial = { bloodGroup: 'AB-', city: 'Fixture City', area: 'Fixture North' };

  async function call(path, { method = 'GET', user, body } = {}) {
    const headers = { Origin: config.APP_ORIGIN };
    if (user) headers.Cookie = `${sessionCookieName}=${issueSessionToken(user.id)}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json() };
  }

  await t.test('limits every profile operation to an authenticated donor', async () => {
    for (const method of ['GET', 'POST', 'PATCH']) {
      const body = method === 'GET' ? undefined : initial;
      assert.equal((await call('/me', { method, body })).status, 401);
      assert.equal((await call('/me', { method, body, user: requester })).status, 403);
    }
    const options = await call('/options', { user: owner });
    assert.equal(options.status, 200);
    assert.deepEqual(options.json.data.locations, locations);
    assert.equal(options.json.data.bloodGroups.length, 8);
    assert.deepEqual((await call('/me', { user: owner })).json.data, { profile: null });
    assert.equal((await call('/me', { user: owner, method: 'PATCH', body: { area: initial.area } })).status, 404);
  });

  await t.test('rejects invalid, incomplete, or privileged inputs', async () => {
    for (const body of [
      { city: initial.city },
      { ...initial, bloodGroup: 'C+' },
      { ...initial, city: 'Unknown City' },
      { ...initial, area: 'Unknown Area' },
      { ...initial, userId: other.id },
      { ...initial, roles: ['admin'] },
      { ...initial, status: 'active' },
      { ...initial, phone: owner.phone },
      { ...initial, eligibilityAnswers: ['Synthetic private answer'] },
    ]) {
      assert.equal((await call('/me', { method: 'POST', user: owner, body })).status, 400);
    }
    assert.equal(await DonorProfile.countDocuments(), 0);
    assert.equal(isCompleteDonorProfile({ bloodGroup: 'AB-', city: initial.city }), false);
  });

  await t.test('creates one default-private profile and rejects a concurrent duplicate', async () => {
    const results = await Promise.all([
      call('/me', { method: 'POST', user: owner, body: initial }),
      call('/me', { method: 'POST', user: owner, body: initial }),
    ]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
    const { profile } = results.find(({ status }) => status === 201).json.data;
    assert.deepEqual(profile, { ...initial, visibility: 'private', complete: true, publicFields: null });
    assert.equal(await DonorProfile.countDocuments({ userId: owner.id }), 1);
  });

  await t.test('rejects owner overrides and only returns allowlisted public fields', async () => {
    assert.equal((await call('/me?userId=' + owner.id, { user: other })).status, 400);
    assert.equal((await call('/me/' + owner.id, { user: other })).status, 404);
    assert.equal((await call('/me', { method: 'PATCH', user: other, body: { userId: owner.id, area: 'Fixture South' } })).status, 400);
    assert.equal((await call('/me', { method: 'PATCH', user: owner, body: { area: 'Unknown Area' } })).status, 400);
    assert.deepEqual((await call('/me', { user: other })).json.data, { profile: null });

    const update = await call('/me', { method: 'PATCH', user: owner, body: { area: 'Fixture South', visibility: 'public' } });
    const expected = { ...initial, area: 'Fixture South' };
    assert.equal(update.status, 200);
    assert.deepEqual(update.json.data.profile.publicFields, expected);
    assert.deepEqual((await call('/me', { user: owner })).json.data, update.json.data);
    assert.deepEqual(publicDonorFields({
      ...expected, visibility: 'public', userId: owner.id, phone: owner.phone,
      email: owner.email, passwordHash, eligibilityAnswers: { private: true }, donationHistory: [],
    }), expected);
    assert.equal(publicDonorFields({ ...expected, area: 'Retired Area', visibility: 'public' }), null);

    await call('/me', { method: 'PATCH', user: owner, body: { visibility: 'private' } });
    assert.equal((await call('/me', { user: owner })).json.data.profile.publicFields, null);
  });

  await t.test('keeps unexpected stored medical fields out of profile responses and rejects answer writes', async () => {
    const medical = { eligibilityAnswers: ['Synthetic private answer'], medicalNotes: 'Synthetic private notes' };
    await DonorProfile.collection.updateOne({ userId: owner._id }, { $set: medical });
    for (const [field, value] of Object.entries(medical)) {
      assert.equal((await call('/me', { user: owner, method: 'PATCH', body: { [field]: value } })).status, 400);
    }

    const publicFields = { ...initial, area: 'Fixture South' };
    const updated = await call('/me', { user: owner, method: 'PATCH', body: { visibility: 'public' } });
    const read = await call('/me', { user: owner });
    for (const result of [updated, read]) {
      assert.equal(result.status, 200);
      assert.deepEqual(result.json.data, {
        profile: { ...publicFields, visibility: 'public', complete: true, publicFields },
      });
    }
    assert.deepEqual((await call('/me', { user: other })).json.data, { profile: null });
  });
});
