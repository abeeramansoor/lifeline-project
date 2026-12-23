import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { app } from '../src/app.js';
import { config } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { AccountRequest } from '../src/models/AccountRequest.js';
import { User } from '../src/models/User.js';

test('records account requests without changing accounts or exposing identifiers', async (t) => {
  const dbName = `lifedrop_requests_test_${randomUUID()}`;
  await connectDatabase(config.MONGODB_URI, { dbName });
  assert.equal(mongoose.connection.name, dbName);
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await disconnectDatabase();
    }
  });
  await Promise.all([User.createIndexes(), AccountRequest.createIndexes()]);
  const password = 'Synthetic account password';
  const passwordHash = await bcrypt.hash(password, 12);
  const [owner, other] = await User.create([
    { phone: '03110000001', email: 'owner@example.test', passwordHash },
    { phone: '03110000002', passwordHash },
  ]);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  function post(path, body, cookie, origin = config.APP_ORIGIN) {
    const headers = { Origin: origin, 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = cookie;
    return fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
  }

  async function login(user) {
    const response = await post('/auth/login', { phone: user.phone, password });
    assert.equal(response.status, 200);
    await response.json();
    return response.headers.get('set-cookie').split(';')[0];
  }

  await t.test('uses a generic reset response, accepts only a phone number, and deduplicates requests', async () => {
    const path = '/auth/password-reset-request';
    assert.equal((await post(path, { phone: owner.phone }, null, 'https://outside.example.test')).status, 403);
    assert.equal((await post(path, { phone: owner.phone, userId: other.id })).status, 400);
    const reset = await post(path, { phone: '0311-0000001' });
    const unknown = await post(path, { phone: '03110000003' });
    assert.equal(reset.status, 202);
    assert.equal(unknown.status, 202);
    assert.deepEqual(await reset.json(), await unknown.json());
    assert.equal((await post(path, { phone: owner.phone })).status, 202);
    const requests = await AccountRequest.find({ kind: 'password-reset' }).lean();
    assert.equal(requests.length, 1);
    assert.equal(String(requests[0].user), owner.id);
    assert.ok(requests[0].requestedAt instanceof Date);
    assert.deepEqual(Object.keys(requests[0]).sort(), ['__v', '_id', 'kind', 'requestedAt', 'user']);
  });

  await t.test('records a deletion request for the current account only, with no irreversible changes', async () => {
    const path = '/account/deletion-request';
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await post(path, {})).status, 401);
    const ownerCookie = await login(owner);
    const otherCookie = await login(other);
    assert.equal((await post(path, { userId: owner.id }, otherCookie)).status, 400);
    assert.equal((await post(path + '?userId=' + owner.id, {}, otherCookie)).status, 400);
    assert.equal((await post(path, {}, ownerCookie, 'https://outside.example.test')).status, 403);

    const responses = await Promise.all([post(path, {}, ownerCookie), post(path, {}, ownerCookie)]);
    assert.deepEqual(responses.map(({ status }) => status), [202, 202]);
    const [first, second] = await Promise.all(responses.map((response) => response.json()));
    assert.deepEqual(first, second);
    const request = first.data.request;
    assert.equal(request.status, 'pending');
    assert.ok(Number.isFinite(Date.parse(request.requestedAt)));
    assert.deepEqual(Object.keys(request).sort(), ['requestedAt', 'status']);

    const ownerStatus = await fetch(base + path, { headers: { Cookie: ownerCookie } });
    const otherStatus = await fetch(base + path, { headers: { Cookie: otherCookie } });
    assert.deepEqual((await ownerStatus.json()).data, { request });
    assert.deepEqual((await otherStatus.json()).data, { request: null });
    assert.equal(await AccountRequest.countDocuments({ kind: 'deletion' }), 1);
    const account = await User.findById(owner.id).select('+passwordHash');
    assert.equal(account.status, 'active');
    assert.equal(account.phone, owner.phone);
    assert.equal(account.email, owner.email);
    assert.equal(account.passwordHash, passwordHash);
  });
});
