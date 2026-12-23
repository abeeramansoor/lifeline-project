import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { app } from '../src/app.js';
import { config } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';

const password = '  Synthetic password  ';
const phone = '+923000000001';

test('registration uses validated input and persists a private account', async (t) => {
  const dbName = `lifedrop_registration_test_${randomUUID()}`;
  await connectDatabase(config.MONGODB_URI, { dbName });
  assert.equal(mongoose.connection.name, dbName);
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await disconnectDatabase();
    }
  });
  await User.createIndexes();

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const url = `http://127.0.0.1:${server.address().port}/api/auth/register`;

  function register(body, query = '') {
    return fetch(url + query, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: config.APP_ORIGIN },
      body: JSON.stringify(body),
    });
  }

  await t.test('creates an active requester and returns only safe account fields', async () => {
    const response = await register({
      phone: ' 0300-000 0001 ',
      password,
      email: ' Synthetic@Example.test ',
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(response.headers.has('ratelimit'));
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(typeof payload.message, 'string');

    const { user } = payload.data;
    assert.deepEqual(Object.keys(user).sort(), [
      'createdAt', 'email', 'id', 'phone', 'roles', 'status', 'updatedAt',
    ]);
    assert.match(user.id, /^[a-f\d]{24}$/);
    assert.equal(user.phone, phone);
    assert.equal(user.email, 'synthetic@example.test');
    assert.deepEqual(user.roles, ['requester']);
    assert.equal(user.status, 'active');
    assert.ok(Number.isFinite(Date.parse(user.createdAt)));
    assert.ok(Number.isFinite(Date.parse(user.updatedAt)));

    const account = await User.findById(user.id);
    assert.equal(account.passwordHash, undefined);
    const stored = await User.findById(user.id).select('+passwordHash');
    assert.equal(stored.phone, phone);
    assert.notEqual(stored.passwordHash, password);
    assert.equal(bcrypt.getRounds(stored.passwordHash), 12);
    assert.equal(await bcrypt.compare(password, stored.passwordHash), true);
    assert.equal(await bcrypt.compare(password.trim(), stored.passwordHash), false);
    assert.equal(Object.hasOwn(stored.toJSON(), 'passwordHash'), false);
    assert.equal(Object.hasOwn(stored.toObject(), 'passwordHash'), false);
    assert.equal(Object.hasOwn(stored.toObject(), 'password'), false);
  });

  await t.test('rejects equivalent phone representations as duplicates', async () => {
    for (const duplicatePhone of [phone, '0092 300 0000001']) {
      const response = await register({ phone: duplicatePhone, password });
      assert.equal(response.status, 409);
      assert.deepEqual(await response.json(), {
        success: false,
        message: 'An account already uses this phone number.',
        errors: [],
      });
    }
    assert.equal(await User.countDocuments({ phone }), 1);
  });

  await t.test('rejects missing, invalid, and privileged input', async () => {
    const valid = { phone: '03000000002', password };
    const cases = [
      { password },
      { phone: valid.phone },
      { ...valid, phone: '' },
      { ...valid, phone: 3000000002 },
      { ...valid, phone: '+92 (0)300 0000002' },
      { ...valid, phone: '+913000000002' },
      { ...valid, email: 'invalid.example.test' },
      { ...valid, email: '   ' },
      { ...valid, password: 'too short' },
      { ...valid, password: '             ' },
      { ...valid, password: 'é'.repeat(37) },
      { ...valid, roles: ['admin'] },
      { ...valid, status: 'suspended' },
      { ...valid, passwordHash: 'fake' },
      { ...valid, isAdmin: true },
      { ...valid, userId: 'fake' },
    ];
    for (const body of cases) {
      const response = await register(body);
      assert.equal(response.status, 400);
      const result = await response.json();
      assert.equal(result.success, false);
      assert.ok(result.errors.length);
    }
    const queryResponse = await register(valid, '?role=admin');
    assert.equal(queryResponse.status, 400);
    await queryResponse.json();
    assert.equal(await User.countDocuments(), 1);
  });

  await t.test('keeps email optional and enforces phone uniqueness under concurrent registration', async () => {
    const responses = await Promise.all([
      register({ phone: '0300 000 0002', password }),
      register({ phone: '+92 300 000 0002', password }),
    ]);
    assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
    for (const response of responses) {
      const result = await response.json();
      if (response.ok) {
        assert.equal(Object.hasOwn(result.data.user, 'email'), false);
      }
    }
    assert.equal(await User.countDocuments({ phone: '+923000000002' }), 1);
    assert.ok((await User.collection.indexes()).some(
      (index) => index.unique && index.key.phone === 1,
    ));
  });

  await t.test('allows donor and requester roles together and rejects unknown roles', async () => {
    const account = await User.findOne({ phone });
    account.roles = ['donor', 'requester'];
    await account.save();
    assert.deepEqual((await User.findById(account.id)).roles, ['donor', 'requester']);
    account.roles.push('unknown');
    await assert.rejects(account.save(), { name: 'ValidationError' });
  });

  await t.test('rate limits valid registration attempts before creating more accounts', async () => {
    for (let index = 0; index < 5; index += 1) {
      const response = await register({ phone, password });
      assert.equal(response.status, 409);
      await response.json();
    }
    const blocked = await register({ phone: '03000000003', password });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.has('retry-after'));
    assert.equal(await User.exists({ phone: '+923000000003' }), null);
  });
});
