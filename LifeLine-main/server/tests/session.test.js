import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { app } from '../src/app.js';
import { config } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { authorize } from '../src/middleware/authorize.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { User } from '../src/models/User.js';

test('production startup rejects missing or weak configuration', () => {
  const valid = {
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://lifedrop.example.test',
    JWT_SECRET: randomBytes(32).toString('hex'),
  };
  for (const [variable, value] of [
    ['JWT_SECRET', undefined],
    ['JWT_SECRET', '0123456789abcdef'.repeat(4)],
    ['APP_ORIGIN', undefined],
    ['APP_ORIGIN', 'http://lifedrop.example.test'],
  ]) {
    const env = { ...process.env, ...valid };
    if (value === undefined) delete env[variable];
    else env[variable] = value;

    const result = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config/env.js')"], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`Missing or invalid environment configuration: ${variable}`));
  }
});

test('cookie authentication and role authorization', async (t) => {
  const dbName = `lifedrop_session_test_${randomUUID()}`;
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
  const password = 'Synthetic session password';
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ phone: '03000000011', passwordHash, roles: ['donor'] });

  const testApp = express();
  for (const role of ['donor', 'requester', 'admin']) {
    testApp.get(`/api/test/${role}`, cookieParser(), authenticate, authorize(role),
      (_request, response) => response.sendStatus(204));
  }
  testApp.use(app);
  testApp.use(errorHandler);
  const server = testApp.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  function post(path, body, { origin = config.APP_ORIGIN, cookie } = {}) {
    const headers = {};
    if (origin !== null) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
  }

  function login(phone = user.phone, suppliedPassword = password) {
    return post('/auth/login', { phone, password: suppliedPassword });
  }

  function get(path, cookie) {
    return fetch(base + path, { headers: cookie ? { Cookie: cookie } : {} });
  }

  let cookie;
  await t.test('login normalizes phone and returns an opaque HttpOnly session cookie', async () => {
    const response = await login('0092 300-0000011');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');

    const setCookie = response.headers.get('set-cookie');
    assert.match(setCookie, /^lifedrop_session=/);
    for (const attribute of ['HttpOnly', 'Path=/api', 'SameSite=Lax', 'Max-Age=3600']) {
      assert.ok(setCookie.split('; ').includes(attribute));
    }
    assert.equal(setCookie.split('; ').includes('Secure'), config.NODE_ENV === 'production');
    assert.doesNotMatch(setCookie, /; Domain=/i);
    cookie = setCookie.split(';')[0];
    const token = cookie.slice(cookie.indexOf('=') + 1);
    assert.deepEqual(Object.keys(jwt.decode(token)).sort(), ['aud', 'exp', 'iat', 'iss', 'sub']);
    const result = await response.json();
    assert.equal(result.data.user.id, user.id);
    assert.equal(result.data.user.phone, user.phone);
    assert.doesNotMatch(JSON.stringify(result), /passwordHash|token/i);
    assert.ok(!JSON.stringify(result).includes(token));
  });

  await t.test('wrong password and unknown phone return the same response', async () => {
    const wrong = await login(user.phone, 'wrong password');
    const unknown = await login('03000000012');
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.headers.get('set-cookie'), null);
    assert.equal(unknown.headers.get('set-cookie'), null);
    assert.deepEqual(await wrong.json(), await unknown.json());
  });

  await t.test('current account validates the cookie and returns safe fields', async () => {
    const current = await get('/auth/me', cookie);
    assert.equal(current.status, 200);
    assert.equal(current.headers.get('cache-control'), 'no-store');
    const result = await current.json();
    assert.equal(result.data.user.id, user.id);
    assert.deepEqual(result.data.user.roles, ['donor']);
    assert.doesNotMatch(JSON.stringify(result), /passwordHash|token/i);

    const validClaims = { issuer: 'lifedrop', audience: 'lifedrop-api', subject: user.id };
    const key = Buffer.from(config.JWT_SECRET, 'hex');
    const invalidTokens = [
      undefined,
      'lifedrop_session=not-a-jwt',
      'lifedrop_session=' + jwt.sign({}, key, { ...validClaims, expiresIn: -1 }),
      'lifedrop_session=' + jwt.sign({}, randomBytes(32), { ...validClaims, expiresIn: 3600 }),
      'lifedrop_session=' + jwt.sign({}, key, validClaims),
      'lifedrop_session=' + jwt.sign({}, key, {
        ...validClaims, subject: new mongoose.Types.ObjectId().toString(), expiresIn: 3600,
      }),
    ];
    for (const invalid of invalidTokens) {
      const response = await get('/auth/me', invalid);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).message, 'Authentication required.');
    }
    const token = cookie.slice(cookie.indexOf('=') + 1);
    const headerOnly = await fetch(base + '/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(headerOnly.status, 401);
    const query = await get('/auth/me?userId=' + user.id, cookie);
    assert.equal(query.status, 400);
  });

  await t.test('uses current roles and keeps admin separate from ordinary accounts', async () => {
    assert.equal((await get('/test/donor')).status, 401);
    assert.equal((await get('/test/donor', cookie)).status, 204);
    assert.equal((await get('/test/requester', cookie)).status, 403);
    assert.equal((await get('/test/admin', cookie)).status, 403);
    await User.updateOne({ _id: user.id }, { roles: ['requester'] });
    assert.equal((await get('/test/requester', cookie)).status, 204);
    assert.equal((await get('/test/donor', cookie)).status, 403);
    await User.updateOne({ _id: user.id }, { roles: ['donor', 'requester'] });
    assert.equal((await get('/test/donor', cookie)).status, 204);
    assert.equal((await get('/test/requester', cookie)).status, 204);
    assert.equal((await get('/test/admin', cookie)).status, 403);
    await User.updateOne({ _id: user.id }, { roles: ['admin'] });
    assert.equal((await get('/test/admin', cookie)).status, 204);
    assert.equal((await get('/test/donor', cookie)).status, 403);
    assert.equal((await get('/auth/me', cookie)).status, 200);
    const privileged = await post('/auth/register', { phone: '03000000013', password, roles: ['admin'] });
    assert.equal(privileged.status, 400);
  });

  await t.test('blocks suspended accounts at login and on an existing session', async () => {
    await User.updateOne({ _id: user.id }, { status: 'suspended' });
    const blocked = await login();
    assert.equal(blocked.status, 401);
    assert.equal((await blocked.json()).message, 'Invalid phone number or password.');
    assert.equal((await get('/auth/me', cookie)).status, 401);
    await User.updateOne({ _id: user.id }, { status: 'active' });
  });

  await t.test('a login-issued cookie expires at its exact cutoff', async (context) => {
    const { exp } = jwt.decode(cookie.slice(cookie.indexOf('=') + 1));
    context.mock.timers.enable({ apis: ['Date'], now: exp * 1000 - 1 });
    assert.equal((await get('/auth/me', cookie)).status, 200);

    context.mock.timers.tick(1);
    const expired = await get('/auth/me', cookie);
    assert.equal(expired.status, 401);
    assert.equal(expired.headers.get('cache-control'), 'no-store');
    assert.equal((await expired.json()).data, undefined);
  });

  await t.test('blocks cross-origin changes and clears the cookie on same-origin logout', async () => {
    for (const origin of ['https://unrelated.example.test', 'null', null]) {
      const blocked = await post('/auth/logout', undefined, { origin, cookie });
      assert.equal(blocked.status, 403);
      assert.equal(blocked.headers.get('set-cookie'), null);
    }
    assert.equal((await post('/auth/login', { phone: user.phone, password }, {
      origin: 'https://unrelated.example.test',
    })).status, 403);
    assert.equal((await get('/auth/logout', cookie)).status, 404);
    const response = await post('/auth/logout', undefined, { cookie });
    assert.equal(response.status, 200);
    const cleared = response.headers.get('set-cookie');
    assert.match(cleared, /^lifedrop_session=;/);
    assert.match(cleared, /Expires=Thu, 01 Jan 1970/);
    for (const attribute of ['HttpOnly', 'Path=/api', 'SameSite=Lax']) {
      assert.ok(cleared.split('; ').includes(attribute));
    }
    assert.equal(cleared.split('; ').includes('Secure'), config.NODE_ENV === 'production');
    assert.equal((await get('/auth/me')).status, 401);
  });

  await t.test('login has a tighter request limit', async () => {
    let response;
    for (let attempt = 0; attempt <= 10; attempt += 1) {
      response = await post('/auth/login', { phone: user.phone });
      if (response.status === 429) break;
      assert.equal(response.status, 400);
    }
    assert.equal(response.status, 429);
    assert.ok(response.headers.has('retry-after'));
  });
});
