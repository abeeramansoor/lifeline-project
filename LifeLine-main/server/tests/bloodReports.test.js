import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { AbuseReport } from '../src/models/AbuseReport.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { BloodRequest } from '../src/models/BloodRequest.js';
import { ContactRequest } from '../src/models/ContactRequest.js';
import { DonorProfile } from '../src/models/DonorProfile.js';
import { User } from '../src/models/User.js';

const city = 'Fixture City';
const area = 'Fixture Area';
process.env.PILOT_LOCATIONS = JSON.stringify([{ city, areas: [area] }]);
const { app } = await import('../src/app.js');
const { config } = await import('../src/config/env.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { issueSessionToken, sessionCookieName } = await import('../src/utils/sessionToken.js');

test('blood request reports preserve privacy and support audited moderation', async (t) => {
  const dbName = 'lifedrop_reports_' + randomUUID();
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
  await Promise.all([User, BloodRequest, AbuseReport, ContactRequest, DonorProfile].map((model) => model.createIndexes()));
  const passwordHash = '$2b$12$' + 'A'.repeat(53);
  const [owner, reporter, admin, donor] = await User.create([
    { phone: '03110009101' },
    { phone: '03110009102', email: 'fixture-reporter@example.test' },
    { phone: '03110009103', roles: ['admin'] },
    { phone: '03110009104', roles: ['donor'] },
  ].map((user) => ({ ...user, passwordHash })));
  const [hidden, closed, dismissed, retryTarget] = await BloodRequest.create(
    ['Hide fixture', 'Close fixture', 'Dismiss fixture', 'Retry fixture'].map((hospitalLocation) => ({
      hospitalLocation, city, area, requesterId: owner.id, bloodGroup: 'O+', units: 2,
      deadline: new Date(Date.now() + 86400000),
    })),
  );
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const queue = '/admin/blood-reports';
  async function call(path, { user, method = 'GET', body } = {}) {
    const headers = { Origin: config.APP_ORIGIN };
    if (user) headers.Cookie = `${sessionCookieName}=${issueSessionToken(user.id)}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json() };
  }
  const report = (target, body, user = reporter) => call(`/requests/${target.id}/reports`, { user, method: 'POST', body });
  const update = (record, action, user = admin, extra = {}) => call(`${queue}/${record.id}/decision`, {
    user, method: 'POST', body: { action, confirm: true, reason: 'Synthetic moderator reason.', ...extra },
  });
  const submitted = { reason: 'misleading', explanation: 'Synthetic reporter explanation.' };

  await t.test('validates reporting, prevents duplicate open reports, and protects the queue', async () => {
    assert.equal((await call(queue)).status, 401);
    assert.equal((await call(queue, { user: owner })).status, 403);
    assert.equal((await call(`/requests/${hidden.id}/reports`, { method: 'POST', body: submitted })).status, 401);
    for (const body of [{ reason: 'fake' }, { ...submitted, reporterId: owner.id },
      { ...submitted, status: 'dismissed' }, { ...submitted, explanation: reporter.email }]) {
      assert.equal((await report(hidden, body)).status, 400);
    }
    const results = await Promise.all([report(hidden, submitted), report(hidden, submitted)]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
    assert.deepEqual(results.find(({ status }) => status === 201).json.data, {});
    for (const target of [closed, dismissed, retryTarget]) assert.equal((await report(target, submitted)).status, 201);
  });

  const findReport = (request) => AbuseReport.findOne({ requestId: request.id });

  await t.test('paginates, filters and exposes only safe report and request fields', async () => {
    const one = await call(queue + '?status=open&requestStatus=open&limit=2', { user: admin });
    const two = await call(queue + '?status=open&requestStatus=open&limit=2&page=2', { user: admin });
    assert.deepEqual(one.json.data.pagination, { page: 1, limit: 2, totalResults: 4, totalPages: 2 });
    assert.equal(new Set([...one.json.data.reports, ...two.json.data.reports].map(({ id }) => id)).size, 4);
    assert.equal((await call(queue + '?status=bogus', { user: admin })).status, 400);
    const target = await findReport(hidden);
    assert.equal((await call(queue + '/' + target.id, { user: owner })).status, 403);
    const detail = (await call(queue + '/' + target.id, { user: admin })).json.data.report;
    assert.equal(detail.reason, submitted.reason);
    assert.equal(detail.explanation, submitted.explanation);
    assert.equal(detail.request.verificationStatus, 'unverified');
    for (const result of [one.json, detail]) {
      for (const value of [owner.id, reporter.phone, reporter.id, reporter.email, donor.phone, 'reporterId']) {
        assert.ok(!JSON.stringify(result).includes(value));
      }
    }
    const ownerRecord = await call('/requests/me/' + hidden.id, { user: owner });
    assert.ok(!JSON.stringify(ownerRecord.json).includes(submitted.explanation));
  });

  await t.test('dismisses a report with a reason and leaves its request public', async () => {
    const record = await findReport(dismissed);
    assert.equal((await update(record, 'dismiss', reporter)).status, 403);
    assert.equal((await update(record, 'dismiss', admin, { confirm: false })).status, 400);
    assert.equal((await update(record, 'dismiss', admin, { reason: undefined })).status, 400);
    assert.equal((await update(record, 'dismiss', admin, { reviewerId: admin.id })).status, 400);
    assert.equal((await update(record, 'dismiss')).json.data.report.status, 'dismissed');
    assert.equal((await update(record, 'dismiss')).status, 200);
    assert.equal((await update(record, 'hide')).status, 409);
    assert.equal((await call('/requests/' + dismissed.id)).status, 200);
    const entries = await AuditLog.find({ reportId: record.id });
    assert.equal(entries.length, 1);
    assert.equal(entries[0].action, 'bloodReport.dismiss');
    assert.equal(entries[0].resourceType, 'BloodRequest');
    assert.equal(entries[0].outcome.status, 'complete');
  });

  await t.test('hides requests from the public and related contact flow while retaining admin review', async () => {
    const donorProfile = await DonorProfile.create({ userId: donor.id, city, area, bloodGroup: 'O+', visibility: 'public' });
    const contact = await ContactRequest.create({ requesterId: owner.id, donorId: donorProfile.id, requestId: hidden.id });
    const consent = '/contact-requests/' + contact.id + '/decision';
    assert.equal((await call(consent, { user: donor, method: 'PATCH', body: { status: 'ACCEPTED', consentToSharePhone: true } })).status, 200);
    const number = '/contact-requests/' + contact.id + '/contact';
    assert.equal((await call(number, { user: owner })).status, 200);
    const entry = await findReport(hidden);
    const moderated = (await update(entry, 'hide')).json.data.report;
    assert.equal(moderated.status, 'reviewed');
    assert.equal(moderated.request.hidden, true);
    assert.equal(moderated.request.status, 'open');
    assert.equal(moderated.request.verificationStatus, 'unverified');
    const list = (await call('/requests')).json.data.requests;
    assert.ok(!list.some(({ id }) => id === hidden.id));
    assert.equal((await call('/requests/' + hidden.id)).status, 404);
    assert.equal((await call(number, { user: owner })).status, 404);
    assert.equal((await report(hidden, submitted)).status, 404);
    const privateView = (await call('/requests/me/' + hidden.id, { user: owner })).json.data.request;
    assert.equal(privateView.hidden, true);
    assert.ok(!JSON.stringify(privateView).includes(submitted.explanation));
    const audit = await AuditLog.findOne({ reportId: entry.id });
    assert.equal(String(audit.actorId), admin.id);
    assert.equal(String(audit.resourceId), hidden.id);
    assert.equal(audit.resourceType, 'BloodRequest');
    assert.equal(audit.reportReason, submitted.reason);
    const privateReport = await AbuseReport.findById(entry.id).select('+decisionReason');
    assert.equal(privateReport.decisionReason, 'Synthetic moderator reason.');
    assert.ok(!JSON.stringify(await AuditLog.collection.findOne({ _id: audit._id })).includes(privateReport.decisionReason));
    assert.ok(audit.createdAt instanceof Date);
    assert.ok(!JSON.stringify(audit).includes(reporter.id));
  });

  await t.test('closes the request via its existing status and supports queue status filters', async () => {
    const entry = await findReport(closed);
    assert.equal((await update(entry, 'close')).json.data.report.request.status, 'closed');
    assert.equal((await call('/requests/' + closed.id)).status, 404);
    const { reports } = (await call(queue + '?status=reviewed&requestStatus=closed', { user: admin })).json.data;
    assert.deepEqual(reports.map(({ id }) => id), [entry.id]);
    assert.equal((await BloodRequest.findById(closed.id).select('+statusChangedBy')).statusChangedBy.toString(), admin.id);
    const log = await AuditLog.findOne({ reportId: entry.id });
    assert.equal(log.action, 'bloodRequest.close');
    assert.equal(log.resourceType, 'BloodRequest');
    assert.equal(log.outcome.status, 'complete');
  });

  await t.test('resumes the same audited decision after an interrupted report update', async (context) => {
    const entry = await findReport(retryTarget);
    const noLog = context.mock.method(console, 'error', () => {});
    const fail = context.mock.method(AbuseReport, 'updateOne', async () => { throw new Error('Synthetic interruption'); });
    assert.equal((await update(entry, 'hide')).status, 500);
    assert.equal((await call('/requests/' + retryTarget.id)).status, 404);
    assert.equal((await findReport(retryTarget)).status, 'open');
    fail.mock.restore();
    assert.equal((await update(entry, 'hide', admin, { reason: undefined })).json.data.report.status, 'reviewed');
    assert.equal(await AuditLog.countDocuments({ reportId: entry.id }), 1);
    assert.equal(noLog.mock.callCount(), 1);
  });

  await t.test('does not credit a hide action when another write took the request down first', async (context) => {
    const target = await BloodRequest.create({
      hospitalLocation: 'Synthetic simultaneous closure', city, area, units: 1, bloodGroup: 'O+',
      requesterId: owner.id, deadline: new Date(Date.now() + 86400000),
    });
    assert.equal((await report(target, submitted, donor)).status, 201);
    const entry = await findReport(target);
    const realUpdate = BloodRequest.updateOne.bind(BloodRequest);
    const race = context.mock.method(BloodRequest, 'updateOne', async (filter, update) => {
      await realUpdate({ _id: target.id }, { $set: { status: 'closed', statusChangedBy: owner.id } });
      return realUpdate(filter, update);
    });
    assert.equal((await update(entry, 'hide')).status, 409);
    race.mock.restore();
    assert.equal((await AuditLog.findOne({ reportId: entry.id })).outcome.status, 'conflict');
    assert.equal((await findReport(target)).status, 'open');
    assert.equal((await BloodRequest.findById(target.id)).hiddenAt, undefined);
    assert.equal((await update(entry, 'dismiss')).json.data.report.status, 'dismissed');
  });

  await t.test('rate limits repeated report submissions', async () => {
    let blocked = false;
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const result = await report(dismissed, submitted);
      if (result.status === 429) { blocked = true; break; }
      assert.ok([201, 409].includes(result.status));
    }
    assert.equal(blocked, true);
  });

  await t.test('filters persisted expiry separately from manual closure and keeps reports reviewable', async () => {
    const { expireBloodRequests } = await import('../src/services/bloodRequestService.js');
    await BloodRequest.updateOne({ _id: dismissed.id }, { deadline: new Date('2024-01-01T00:00:00Z') });
    assert.equal(await expireBloodRequests(), 1);
    const result = await call(queue + '?requestStatus=expired', { user: admin });
    assert.equal(result.status, 200);
    const [listed] = result.json.data.reports;
    assert.equal(result.json.data.pagination.totalResults, 1);
    assert.equal(listed.request.id, dismissed.id);
    assert.equal(listed.request.status, 'expired');
    const detail = await call(queue + '/' + listed.id, { user: admin });
    assert.equal(detail.json.data.report.request.status, 'expired');
  });
});
