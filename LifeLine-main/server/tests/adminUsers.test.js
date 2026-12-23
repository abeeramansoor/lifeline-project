import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { AppSetting } from '../src/models/AppSetting.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { ContactRequest } from '../src/models/ContactRequest.js';
import { Donation } from '../src/models/Donation.js';
import { DonorProfile } from '../src/models/DonorProfile.js';
import { Notification } from '../src/models/Notification.js';
import { User } from '../src/models/User.js';

const city = 'Fixture City';
const area = 'Fixture Area';
const policy = { version: 'synthetic-admin-users', intervalDays: 3, countUnconfirmed: false };
process.env.PILOT_LOCATIONS = JSON.stringify([{ city, areas: [area] }]);
process.env.APPROVED_DONATION_COOLDOWN = JSON.stringify(policy);

const { app } = await import('../src/app.js');
const { config } = await import('../src/config/env.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { issueSessionToken, sessionCookieName } = await import('../src/utils/sessionToken.js');
const path = '/admin/users';

test('administrative user management restricts account data and audits status changes', async (t) => {
  const dbName = 'lifedrop_admin_users_' + randomUUID();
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
  await Promise.all([User, ContactRequest, Donation, DonorProfile, Notification].map((model) => model.createIndexes()));

  const password = 'Synthetic-admin-users-password';
  const passwordHash = await bcrypt.hash(password, 12);
  const [admin, donor, requester, inactiveAdmin, extra] = await User.create([
    { phone: '03110009801', roles: ['admin'] },
    { phone: '03110009802', roles: ['donor', 'requester'], email: 'synthetic-donor@example.test' },
    { phone: '03110009803' },
    { phone: '03110009804', roles: ['admin'], status: 'suspended' },
    { phone: '03110009805' },
  ].map((user) => ({ ...user, passwordHash })));
  const profile = await DonorProfile.create({ userId: donor.id, city, area, bloodGroup: 'O+', visibility: 'public' });
  await Donation.create({
    donorId: profile.id, place: 'Synthetic venue', confirmationStatus: 'confirmed', donationDate: new Date('2024-01-01'),
  });
  await AppSetting.create({ _id: 'donationCooldown', enabled: true, policy, changedBy: admin.id, changedAt: new Date() });

  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function call(route, { user, method = 'GET', body, cookie } = {}) {
    const headers = { Origin: config.APP_ORIGIN };
    if (user) headers.Cookie = `${sessionCookieName}=${issueSessionToken(user.id)}`;
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + route, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json(), headers: response.headers };
  }
  const detail = (user) => path + '/' + user.id;
  const act = (target, action, body, user = admin) => call(detail(target) + '/' + action, { user, method: 'POST', body });
  const list = (query) => call(path + '?' + new URLSearchParams(query), { user: admin });
  const login = (user) => call('/auth/login', { method: 'POST', body: { phone: user.phone, password } });

  await t.test('validates access, pagination, exact search, filtering and safe projection', async () => {
    assert.equal((await call(path)).status, 401);
    assert.equal((await call(detail(donor), { user: requester })).status, 403);
    assert.equal((await act(donor, 'suspend', { reason: 'Synthetic test' }, donor)).status, 403);
    assert.equal((await call(path, { user: inactiveAdmin })).status, 401);
    const first = await list({ limit: 2 });
    assert.equal(first.headers.get('cache-control'), 'no-store');
    assert.deepEqual(first.json.data.pagination, { page: 1, limit: 2, totalResults: 5, totalPages: 3 });
    const second = await list({ limit: 2, page: 2 });
    assert.ok(first.json.data.users.every((user) => !second.json.data.users.some(({ id }) => id === user.id)));
    for (const q of [donor.id.toUpperCase(), '0311 0009802', 'SYNTHETIC-DONOR@EXAMPLE.TEST']) {
      const match = await list({ q, role: 'donor', status: 'active' });
      assert.deepEqual(match.json.data.users.map(({ id }) => id), [donor.id]);
    }
    assert.deepEqual((await list({ status: 'suspended', role: 'admin' })).json.data.users.map(({ id }) => id), [inactiveAdmin.id]);
    for (const query of [{ q: '.*' }, { limit: '51' }, { role: 'moderator' }, { status: 'deleted' }, { actorId: admin.id }]) {
      assert.equal((await list(query)).status, 400);
    }
    const { json } = await call(detail(donor), { user: admin });
    assert.equal(json.data.user.donorProfileStatus, 'complete');
    assert.deepEqual(Object.keys(json.data.user).sort(), ['canChangeStatus', 'createdAt', 'donorProfileStatus', 'id', 'roles', 'status']);
    assert.ok(!JSON.stringify([first.json, json]).includes(donor.email));
    assert.ok(!JSON.stringify([first.json, json]).includes(donor.phone));
    assert.equal((await call(path + '/' + new mongoose.Types.ObjectId(), { user: admin })).status, 404);
  });

  await t.test('rejects missing reasons, mass assignment, self-suspension and changes to other admins', async () => {
    for (const body of [undefined, {}, { reason: ' ' }, { reason: 'x'.repeat(241) }, { reason: donor.phone },
      { reason: 'Synthetic reason', actorId: admin.id, roles: ['admin'] }]) {
      assert.equal((await act(donor, 'suspend', body)).status, 400);
    }
    assert.equal((await act(donor, 'reactivate', { roles: ['admin'] })).status, 400);
    assert.equal((await act(admin, 'suspend', { reason: 'Synthetic reason' })).status, 403);
    assert.equal((await act(inactiveAdmin, 'reactivate')).status, 403);
    assert.equal(await User.countDocuments({ status: 'active', roles: 'admin' }), 1);
    assert.equal(await AuditLog.countDocuments(), 0);
  });

  await t.test('suspends immediately and reactivates without restoring a session or private contact consent', async () => {
    const initialLogin = await login(donor);
    assert.equal(initialLogin.status, 200);
    assert.deepEqual(initialLogin.json.data.user.roles, ['donor', 'requester']);
    const originalCookie = initialLogin.headers.get('set-cookie').split(';')[0];
    const asDonor = (route, options) => call(route, { ...options, cookie: originalCookie });
    assert.equal((await asDonor('/donors/me')).status, 200);
    assert.equal((await asDonor('/donations/me')).status, 200);
    assert.equal((await asDonor('/admin/session')).status, 403);

    const noticeInput = {
      hospitalLocation: 'Synthetic centre', city, area, bloodGroup: 'O+', units: 1,
      deadline: new Date(Date.now() + 86_400_000).toISOString(),
    };
    const notice = await asDonor('/requests', { method: 'POST', body: noticeInput });
    assert.equal(notice.status, 201);
    const ownedNotice = '/requests/me/' + notice.json.data.request.id;
    assert.equal((await asDonor(ownedNotice)).status, 200);

    const before = await call('/donors/search');
    const { contactRef } = before.json.data.donors[0];
    const created = await call('/contact-requests', { user: requester, method: 'POST', body: { contactRef } });
    const { id: oldContact } = created.json.data.contact;
    const decision = `/contact-requests/${oldContact}/decision`;
    const number = `/contact-requests/${oldContact}/contact`;
    assert.equal((await asDonor(decision, { method: 'PATCH', body: { status: 'ACCEPTED', consentToSharePhone: true } })).status, 200);
    assert.equal((await call(number, { user: requester })).status, 200);

    const reason = 'Synthetic policy review.';
    const changed = await act(donor, 'suspend', { reason });
    assert.equal(changed.status, 200);
    assert.equal(changed.json.data.user.status, 'suspended');
    for (const [route, method, body] of [
      ['/auth/me', 'GET'], ['/donors/me', 'GET'], ['/donations/me', 'GET'],
      ['/notifications', 'GET'], ['/support/tickets', 'GET'], [ownedNotice, 'GET'],
      ['/requests', 'POST', noticeInput], ['/contact-requests/inbox', 'GET'],
      [decision, 'PATCH', { status: 'DECLINED' }], ['/account/deletion-request', 'GET'],
    ]) {
      const result = await asDonor(route, { method, body });
      assert.equal(result.status, 401, route);
      assert.equal(result.headers.get('cache-control'), 'no-store', route);
      assert.equal(result.json.data, undefined, route);
    }
    assert.equal((await login(donor)).status, 401);
    assert.equal((await call('/donors/search')).json.data.donors.length, 0);
    assert.equal((await call(number, { user: requester })).status, 404);

    assert.equal((await act(donor, 'reactivate')).json.data.user.status, 'active');
    assert.equal((await asDonor('/auth/me')).status, 401);
    const signedIn = await login(donor);
    assert.equal(signedIn.status, 200);
    const freshCookie = signedIn.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/auth/me', { cookie: freshCookie })).status, 200);
    assert.equal((await call(number, { user: requester })).status, 404);
    const search = await call('/donors/search');
    assert.equal(search.json.data.donors.length, 1);
    assert.equal((await DonorProfile.findById(profile.id)).updatedAt.getTime(), profile.updatedAt.getTime());

    const next = await call('/contact-requests', { user: requester, method: 'POST', body: { contactRef: search.json.data.donors[0].contactRef } });
    const renewedContact = next.json.data.contact.id;
    assert.equal((await call(`/contact-requests/${renewedContact}/decision`, {
      cookie: freshCookie, method: 'PATCH', body: { status: 'ACCEPTED', consentToSharePhone: true },
    })).status, 200);
    assert.equal((await call(`/contact-requests/${renewedContact}/contact`, { user: requester })).status, 200);
    for (const [action, expectedReason] of [['user.suspend', reason], ['user.reactivate', undefined]]) {
      const record = await AuditLog.findOne({ action, resourceId: donor.id });
      assert.equal(String(record.actorId), admin.id);
      assert.equal(record.resourceType, 'User');
      assert.equal(record.reason, undefined);
      if (expectedReason) {
        assert.equal((await User.findById(donor.id).select('+lastSuspensionReason')).lastSuspensionReason, expectedReason);
        assert.ok(!JSON.stringify(await AuditLog.collection.findOne({ _id: record._id })).includes(expectedReason));
      }
      assert.equal(record.outcome.status, 'complete');
      assert.ok(record.createdAt instanceof Date);
    }

    await act(requester, 'suspend', { reason });
    await act(requester, 'reactivate');
    const signedRequester = await login(requester);
    const requesterCookie = signedRequester.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(`/contact-requests/${renewedContact}/contact`, { cookie: requesterCookie })).status, 404);
  });

  await t.test('requires an audit intent before changing status and repairs a completed change on retry', async (context) => {
    const log = context.mock.method(console, 'error', () => {});
    const failCreate = context.mock.method(AuditLog, 'create', async () => { throw new Error('Synthetic audit error'); });
    const reason = 'Synthetic audit check';
    assert.equal((await act(extra, 'suspend', { reason })).status, 500);
    assert.equal((await User.findById(extra.id)).status, 'active');
    failCreate.mock.restore();

    const failFinish = context.mock.method(AuditLog, 'updateOne', async () => { throw new Error('Synthetic audit completion error'); });
    assert.equal((await act(extra, 'suspend', { reason })).status, 500);
    assert.equal((await User.findById(extra.id)).status, 'suspended');
    assert.equal((await AuditLog.findOne({ resourceId: extra.id })).outcome.status, 'processing');
    failFinish.mock.restore();
    assert.equal((await act(extra, 'suspend', { reason })).status, 200);
    assert.equal((await AuditLog.findOne({ resourceId: extra.id })).outcome.status, 'complete');
    assert.equal(await AuditLog.countDocuments({ resourceId: extra.id }), 1);
    assert.equal(log.mock.callCount(), 2);
  });
});
