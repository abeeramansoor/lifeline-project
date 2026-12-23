import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { app } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { config } from '../src/config/env.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { beginAudit, finishAudit } from '../src/services/auditService.js';
import { AccountRequest } from '../src/models/AccountRequest.js';
import { EmergencyAlert } from '../src/models/EmergencyAlert.js';
import { User } from '../src/models/User.js';
import { issueSessionToken, sessionCookieName } from '../src/utils/sessionToken.js';

test('the admin namespace uses current account permissions and keeps privileged account changes off the web', async (t) => {
  const dbName = 'lifedrop_admin_access_' + randomUUID();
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
  await Promise.all([User.createIndexes(), AccountRequest.createIndexes(), EmergencyAlert.createIndexes()]);

  const passwordHash = '$2b$12$' + 'A'.repeat(53);
  const [requester, donor, admin, suspended] = await User.create([
    { phone: '03110009701', passwordHash },
    { phone: '03110009702', passwordHash, roles: ['donor', 'requester'] },
    { phone: '03110009703', passwordHash, roles: ['admin'] },
    { phone: '03110009704', passwordHash, roles: ['admin'], status: 'suspended' },
  ]);

  const origin = 'http://127.0.0.1:' + server.address().port;
  const sessionPath = '/admin/session';
  const settingsPath = '/admin/settings/donation-cooldown';
  const alertsPath = '/admin/emergency-alerts';

  function tokenFor(user) {
    return issueSessionToken(user.id);
  }

  async function call(path, { token, method = 'GET', body, headers = {} } = {}) {
    const requestHeaders = { Origin: config.APP_ORIGIN, ...headers };
    if (token) requestHeaders.Cookie = `${sessionCookieName}=${token}`;
    if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
    const response = await fetch(origin + '/api' + path, { method, headers: requestHeaders, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json(), cache: response.headers.get('cache-control') };
  }

  await t.test('protects the access check and existing reads and writes from visitors and non-admins', async () => {
    const routes = [
      [sessionPath, 'GET'],
      [settingsPath, 'GET'],
      [settingsPath, 'PUT', { enabled: false, confirm: true }],
      [alertsPath, 'GET'],
      [alertsPath + '/preview', 'GET'],
      [alertsPath, 'POST', {}],
      [alertsPath + '/000000000000000000000001/retry', 'POST', { confirm: true }],
    ];
    const spoofedHeaders = { 'X-User-Id': admin.id, 'X-Role': 'admin', 'X-Admin-Id': admin.id };
    for (const [path, method, body] of routes) {
      for (const [token, expected] of [
        [undefined, 401], [tokenFor(requester), 403], [tokenFor(donor), 403], [tokenFor(suspended), 401],
      ]) {
        const result = await call(path, { token, method, body, headers: spoofedHeaders });
        assert.equal(result.status, expected, method + ' ' + path);
        assert.equal(result.json.success, false);
        assert.equal(result.cache, 'no-store');
      }
    }
    assert.equal((await call(sessionPath, { token: 'invalid-session' })).status, 401);
    const token = tokenFor(admin);
    assert.deepEqual(await call(sessionPath, { token }), {
      status: 200, json: { success: true, data: {} }, cache: 'no-store',
    });
    for (const path of [settingsPath, alertsPath]) assert.equal((await call(path, { token })).status, 200);
    assert.equal((await call(sessionPath + '?adminId=' + admin.id, { token })).status, 400);
  });

  await t.test('rejects role assignment during public registration and through modified account requests', async () => {
    const phone = '03110009705';
    const password = 'Synthetic-admin-test-password';
    for (const extra of [{ roles: ['admin'] }, { role: 'admin' }, { status: 'active', adminId: admin.id }]) {
      assert.equal((await call('/auth/register', { method: 'POST', body: { phone, password, ...extra } })).status, 400);
    }
    const created = await call('/auth/register', { method: 'POST', body: { phone, password } });
    assert.equal(created.status, 201);
    assert.deepEqual(created.json.data.user.roles, ['requester']);
    const token = tokenFor(requester);
    const body = { roles: ['admin'], userId: requester.id };
    assert.equal((await call('/account/deletion-request', { token, method: 'POST', body })).status, 400);
    assert.equal((await call('/auth/me', { token, method: 'PATCH', body })).status, 404);
    assert.equal((await call('/admin/users/' + requester.id, { token, method: 'PATCH', body })).status, 403);
    assert.deepEqual((await User.findById(requester.id)).roles, ['requester']);
  });

  await t.test('even an admin cannot grant privileges or suspend or remove the last active administrator through the app', async () => {
    const token = tokenFor(admin);
    assert.equal(await User.countDocuments({ roles: 'admin', status: 'active' }), 1);
    assert.equal((await call('/admin/users/' + requester.id + '/roles', {
      token, method: 'PATCH', body: { roles: ['admin'] },
    })).status, 404);
    assert.equal((await call('/admin/users/' + admin.id + '/status', {
      token, method: 'PATCH', body: { status: 'suspended' },
    })).status, 404);
    assert.equal((await call('/admin/users/' + admin.id, { token, method: 'DELETE' })).status, 404);
    assert.equal((await call('/account/deletion-request', { token, method: 'POST' })).status, 202);
    assert.equal(await User.countDocuments({ roles: 'admin', status: 'active' }), 1);
    assert.equal((await call(sessionPath, { token })).status, 200);
    assert.deepEqual((await User.findById(requester.id)).roles, ['requester']);
  });

  await t.test('allows only action-specific audit metadata and exposes no audit read or write route', async () => {
    const sensitive = 'Synthetic sensitive payload excluded from audit';
    const entry = await beginAudit({
      actorId: admin.id, action: 'supportTicket.status', resourceId: requester.id,
      supportStatusChange: { previousStatus: 'open', newStatus: 'closed', message: sensitive },
      resourceType: 'User', actorEmail: sensitive, reason: sensitive, message: sensitive,
      token: sensitive, password: sensitive, otp: sensitive, privateEligibilityAnswers: [sensitive],
    });
    await finishAudit(entry._id, 'complete');
    const stored = await AuditLog.collection.findOne({ _id: entry._id });
    assert.equal(stored.resourceType, 'SupportTicket');
    assert.deepEqual(stored.supportStatusChange, { previousStatus: 'open', newStatus: 'closed' });
    assert.ok(!JSON.stringify(stored).includes(sensitive));
    await assert.rejects(finishAudit(entry._id, 'conflict'), /required audit outcome/i);
    for (const [path, method] of [
      ['/admin/audit', 'GET'], ['/admin/audit-logs', 'GET'],
      ['/admin/audit-logs/' + entry.id, 'PATCH'], ['/admin/audit-logs/' + entry.id, 'DELETE'],
    ]) {
      assert.equal((await call(path, { method })).status, 401);
      assert.equal((await call(path, { method, token: tokenFor(requester) })).status, 403);
      assert.equal((await call(path, { method, token: tokenFor(admin) })).status, 404);
    }
    assert.equal((await call('/audit-logs/' + entry.id, { token: tokenFor(requester) })).status, 404);
    assert.deepEqual(await AuditLog.collection.findOne({ _id: entry._id }), stored);
  });

  await t.test('revokes access on the next request when the role or account status changes', async () => {
    const token = tokenFor(admin);
    assert.equal((await call(sessionPath, { token })).status, 200);
    // Direct database edits simulate an operator changing a synthetic account outside the application.
    await User.collection.updateOne({ _id: admin._id }, { $set: { roles: ['requester'] } });
    assert.equal((await call(sessionPath, { token })).status, 403);
    assert.equal((await call(settingsPath, { token })).status, 403);
    await User.collection.updateOne({ _id: admin._id }, { $set: { roles: ['admin'], status: 'suspended' } });
    assert.equal((await call(sessionPath, { token })).status, 401);
    assert.equal((await call(alertsPath, { token })).status, 401);
  });
});
