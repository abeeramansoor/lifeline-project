import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from '../../server/node_modules/express/index.js';
import mongoose from '../../server/node_modules/mongoose/index.js';
import bcrypt from '../../server/node_modules/bcrypt/bcrypt.js';

const browserDriver = process.env.BAKHSH_BROWSER_DRIVER;
const chromiumPath = process.env.BAKHSH_CHROMIUM;
assert.ok(browserDriver && chromiumPath, 'Set BAKHSH_BROWSER_DRIVER and BAKHSH_CHROMIUM to the local driver and browser.');
const { chromium } = await import(pathToFileURL(resolve(browserDriver)).href);
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const city = 'Fixture City';
const area = 'Fixture North';
const policy = { version: 'synthetic-pilot-only', intervalDays: 3, countUnconfirmed: false };
const password = 'Synthetic rehearsal password';

test('Phase 1 pilot workflows share one synthetic environment', async (t) => {
  const host = express();
  const server = host.listen(0, '127.0.0.1');
  t.after(() => new Promise((done) => server.close(done)));
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const dbName = 'bakhsh_pilot_' + randomUUID();
  const uri = 'mongodb://127.0.0.1:27017';
  // Always use a new loopback database, even when the caller has production variables.
  Object.assign(process.env, {
    NODE_ENV: 'test', APP_ORIGIN: origin, MONGODB_URI: uri,
    PILOT_LOCATIONS: JSON.stringify([{ city, areas: [area] }]),
    APPROVED_DONATION_COOLDOWN: JSON.stringify(policy),
  });
  delete process.env.JWT_SECRET;

  const { app } = await import('../../server/src/app.js');
  host.use((request, response, next) => {
    if (request.path.startsWith('/api/')) return app(request, response, next);
    next();
  });
  host.use(express.static(dist));
  host.get(/.*/, (_request, response) => response.sendFile('index.html', { root: dist }));

  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 3000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  const { User } = await import('../../server/src/models/User.js');
  const { DonorProfile } = await import('../../server/src/models/DonorProfile.js');
  const { Donation } = await import('../../server/src/models/Donation.js');
  const { BloodRequest } = await import('../../server/src/models/BloodRequest.js');
  const { expireBloodRequests } = await import('../../server/src/services/bloodRequestService.js');
  const { ContactRequest } = await import('../../server/src/models/ContactRequest.js');
  const { Notification } = await import('../../server/src/models/Notification.js');
  const { AbuseReport } = await import('../../server/src/models/AbuseReport.js');
  const { AuditLog } = await import('../../server/src/models/AuditLog.js');
  await Promise.all([User, DonorProfile, Donation, BloodRequest, ContactRequest, Notification, AbuseReport].map((model) => model.createIndexes()));

  const passwordHash = await bcrypt.hash(password, 12);
  const [donor, recent, incomplete, hidden, suspended, other, admin] = await User.create([
    { roles: ['donor', 'requester'] }, { roles: ['donor'] }, { roles: ['donor'] },
    { roles: ['donor'] }, { roles: ['donor'], status: 'suspended' }, { roles: ['requester'] },
    { roles: ['admin'] },
  ].map((account, index) => ({ phone: '0311000870' + index, passwordHash, ...account })));

  const fixtures = await DonorProfile.create([recent, incomplete, hidden, suspended].map((account) => ({
    userId: account.id, bloodGroup: 'O+', city, area, visibility: account === hidden ? 'private' : 'public',
  })));
  await DonorProfile.collection.updateOne({ _id: fixtures[1]._id }, { $unset: { area: '' } });
  await Donation.create(fixtures.map((profile, index) => ({
    donorId: profile.id, confirmationStatus: 'confirmed', place: 'Synthetic venue',
    donationDate: index === 0 ? new Date() : new Date('2024-01-01T00:00:00Z'),
  })));

  const browser = await chromium.launch({ executablePath: chromiumPath });
  t.after(() => browser.close());
  const errors = [];
  async function open(width) {
    const page = await browser.newPage({ viewport: { width, height: width === 360 ? 800 : 900 } });
    page.setDefaultTimeout(8000);
    page.on('pageerror', (error) => errors.push(error.name));
    return page;
  }
  const go = (page, path) => page.goto(origin + path);
  const button = (page, name) => page.getByRole('button', { name, exact: true });
  const heading = (page, name) => page.getByRole('heading', { name, exact: true }).waitFor();
  const label = (page, name) => page.getByLabel(name, { exact: true });
  const noOverflow = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  async function credentials(page, phone, secret = password) {
    await label(page, 'Mobile number').fill(phone);
    await label(page, 'Password').fill(secret);
  }
  async function signIn(page, phone) {
    await go(page, '/login');
    await credentials(page, phone);
    await button(page, 'Sign in').click();
    await heading(page, 'Your account');
  }
  async function api(page, path, method = 'GET', body) {
    return page.evaluate(async ({ path, method, body }) => {
      const response = await fetch('/api' + path, {
        method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    }, { path, method, body });
  }
  const requester = await open(360);
  const donorPage = await open(360);
  const adminPage = await open(1440);
  const unrelated = await open(1440);
  const guest = await open(360);
  const requesterPhone = '03110008709';
  await go(guest, '/');
  await guest.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await Promise.all([requester, donorPage, adminPage].map((page) => go(page, '/')));
  for (const page of [guest, requester, donorPage, adminPage]) {
    await page.getByRole('link', { name: 'LifeLine', exact: true }).waitFor();
    await page.locator('footer').getByText('LifeLine', { exact: true }).waitFor();
    assert.equal(await page.title(), 'LifeLine');
  }

  async function waitForSharedRateBudget(minimum) {
    // All synthetic browsers use one loopback address. Respect the real API
    // window when running many independent user workflows consecutively.
    const response = await fetch(origin + '/api/health');
    const budget = response.headers.get('ratelimit') ?? '';
    const remaining = Number(budget.match(/;\s*r=(\d+)/)?.[1]);
    const resetAfter = Number(budget.match(/;\s*t=(\d+)/)?.[1]);
    assert.ok(Number.isFinite(remaining) && Number.isFinite(resetAfter));
    if (remaining < minimum) await delay((resetAfter + 1) * 1000);
  }

  await t.test('registers, validates, signs in and out without granting privileges', async () => {
    await go(requester, '/register');
    await noOverflow(requester);
    await credentials(requester, requesterPhone, 'short');
    await button(requester, 'Create account').click();
    await requester.getByText(/Use at least 12 characters/).waitFor();
    assert.equal((await api(guest, '/auth/register', 'POST', { phone: requesterPhone, password, roles: ['admin'] })).status, 400);
    await credentials(requester, requesterPhone);
    await button(requester, 'Create account').click();
    await heading(requester, 'Sign in');
    await credentials(requester, requesterPhone, 'Wrong synthetic password');
    await button(requester, 'Sign in').click();
    await requester.getByText('Invalid phone number or password.').waitFor();
    await signIn(requester, requesterPhone);
    await button(requester, 'Sign out').click();
    await heading(requester, 'Sign in');
    assert.equal((await api(requester, '/auth/me')).status, 401);
    await go(requester, '/register');
    await credentials(requester, requesterPhone);
    await button(requester, 'Create account').click();
    await requester.getByText('An account already uses this phone number.').waitFor();
    await signIn(requester, requesterPhone);
    await signIn(unrelated, other.phone);
    await go(unrelated, '/admin');
    await heading(unrelated, 'Access denied');
  });

  await t.test('opens the admin dashboard and configures the synthetic cooldown', async () => {
    await signIn(adminPage, admin.phone);
    await go(adminPage, '/admin');
    await heading(adminPage, 'Admin dashboard');
    await noOverflow(adminPage);
    assert.equal((await api(adminPage, '/admin/settings/donation-cooldown', 'PUT', {
      enabled: true, version: policy.version, confirm: true,
    })).status, 200);
    await go(adminPage, '/admin/settings/donation-cooldown');
    await heading(adminPage, 'Donation cooldown settings');
    await adminPage.getByText(policy.version, { exact: true }).first().waitFor();
  });

  await t.test('creates a profile and donation and filters eligible donors', async () => {
    await signIn(donorPage, donor.phone);
    await go(donorPage, '/donor-profile');
    await label(donorPage, 'Blood group').selectOption('O+');
    await label(donorPage, 'City').selectOption(city);
    await label(donorPage, 'Area').selectOption(area);
    await label(donorPage, 'Search visibility').selectOption('public');
    await button(donorPage, 'Create profile').click();
    await button(donorPage, 'Save changes').waitFor();
    await donorPage.getByText(/medically reviewed policy is unavailable/).waitFor();
    await noOverflow(donorPage);

    await go(donorPage, '/donations');
    await label(donorPage, 'Donation date').fill('2024-01-01');
    await label(donorPage, 'Place').fill('Synthetic self-reported venue');
    await button(donorPage, 'Save donation').click();
    await donorPage.getByText('Synthetic self-reported venue', { exact: true }).waitFor();
    const selfReported = await Donation.findOne({ place: 'Synthetic self-reported venue' });
    assert.equal(selfReported.confirmationStatus, 'unconfirmed');
    const profile = await DonorProfile.findOne({ userId: donor.id });
    await Donation.create({
      donorId: profile.id, donationDate: new Date('2024-01-02T00:00:00Z'),
      confirmationStatus: 'confirmed', place: 'Synthetic historical record',
    });
    assert.equal((await api(donorPage, '/donors/me/cooldown')).body.data.cooldown.status, 'cooldown_elapsed');
    await go(requester, '/donor-search');
    await label(requester, 'Blood group').selectOption('O+');
    await label(requester, 'City').selectOption(city);
    await button(requester, 'Search').click();
    await heading(requester, area);
    await noOverflow(requester);
    const { donors, pagination } = (await api(guest, '/donors/search?bloodGroup=O%2B&city=Fixture+City&limit=1')).body.data;
    assert.equal(pagination.totalResults, 1);
    assert.deepEqual(Object.keys(donors[0]).sort(), ['area', 'bloodGroup', 'city', 'contactRef']);
    assert.equal((await api(guest, '/donors/search?page=2&limit=1')).body.data.donors.length, 0);
    assert.equal(await requester.getByText(donor.phone, { exact: true }).count(), 0);
  });

  let noticeId;
  await t.test('posts and tracks notices and filters expired and moderated requests', async () => {
    await go(requester, '/requests/new');
    await label(requester, 'Blood group').selectOption('O+');
    await label(requester, 'City').selectOption(city);
    await label(requester, 'Area').selectOption(area);
    await label(requester, 'Hospital or donation location').fill('Synthetic pilot centre');
    await label(requester, 'Units needed').fill('2');
    await label(requester, 'Deadline (Pakistan time)').fill(new Date(Date.now() + 90_000_000).toISOString().slice(0, 16));
    await button(requester, 'Post request').click();
    await heading(requester, 'Synthetic pilot centre');
    await noOverflow(requester);
    noticeId = new URL(requester.url()).pathname.split('/').at(-1);
    assert.equal((await api(guest, '/requests/' + noticeId)).status, 200);
    const owner = await User.findOne({ phone: '+923110008709' });
    const [expired, fulfilled] = await BloodRequest.create([
      { deadline: new Date('2024-01-01'), status: 'open', hospitalLocation: 'Synthetic expired centre' },
      { deadline: new Date(Date.now() + 86_400_000), status: 'fulfilled', hospitalLocation: 'Synthetic fulfilled centre' },
    ].map((entry) => ({ requesterId: owner.id, city, area, units: 1, bloodGroup: 'O+', ...entry })));
    for (const request of [expired, fulfilled]) assert.equal((await api(guest, '/requests/' + request.id)).status, 404);
    assert.equal(await expireBloodRequests(), 1);
    assert.equal(await expireBloodRequests(), 0);
    await go(requester, '/requests/me/' + expired.id);
    await requester.getByText('Expired', { exact: true }).waitFor();
    const displayedDeadline = new Intl.DateTimeFormat('en-PK', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi',
    }).format(expired.deadline);
    await requester.getByText(displayedDeadline + ' PKT', { exact: true }).waitFor();
    assert.equal(await button(requester, 'Mark fulfilled').count(), 0);
    assert.equal((await BloodRequest.findById(expired.id)).status, 'expired');

    const reported = await api(unrelated, '/requests/' + noticeId + '/reports', 'POST', { reason: 'duplicate' });
    assert.equal(reported.status, 201);
    const report = await AbuseReport.findOne({ requestId: noticeId });
    assert.ok(report);
    assert.equal((await api(adminPage, '/admin/blood-reports/' + report.id + '/decision', 'POST', {
      action: 'hide', confirm: true, reason: 'Synthetic moderation decision',
    })).status, 200);
    assert.equal((await api(guest, '/requests/' + noticeId)).status, 404);
    await go(requester, '/requests/me/' + fulfilled.id);
    await requester.getByText('Fulfilled', { exact: true }).waitFor();
  });

  await t.test('shares a phone only after consent and delivers owner-scoped notifications', async () => {
    await go(requester, '/donor-search');
    await button(requester, 'Search').click();
    await button(requester, 'Request Contact').click();
    await button(requester, 'Send contact request').click();
    await requester.getByRole('link', { name: 'View sent requests' }).click();
    await requester.getByText('Pending', { exact: true }).waitFor();
    assert.equal(await button(requester, 'Show phone number').count(), 0);
    const contact = await ContactRequest.findOne();
    const phonePath = '/contact-requests/' + contact.id + '/contact';
    assert.equal((await api(requester, phonePath)).status, 404);
    const { donors } = (await api(guest, '/donors/search')).body.data;
    assert.equal((await api(requester, '/contact-requests', 'POST', { contactRef: donors[0].contactRef })).status, 409);
    await go(donorPage, '/contact-requests/inbox');
    const consent = donorPage.getByRole('checkbox', { name: /share my account phone number/ });
    await consent.waitFor();
    assert.equal(await consent.isChecked(), false);
    await consent.check();
    await button(donorPage, 'Accept and share phone').click();
    await donorPage.getByText('Accepted', { exact: true }).waitFor();
    await requester.reload();
    await button(requester, 'Show phone number').click();
    await requester.getByText(donor.phone, { exact: true }).waitFor();
    assert.equal((await api(unrelated, phonePath)).status, 404);
    await noOverflow(requester);
    await go(requester, '/notifications');
    await heading(requester, 'Contact request accepted');
    assert.equal(await requester.getByText(donor.phone, { exact: true }).count(), 0);
    await noOverflow(requester);
    const { notifications } = (await api(requester, '/notifications')).body.data;
    const wrongRead = await api(unrelated, '/notifications/' + notifications[0].id + '/read', 'PATCH');
    assert.equal(wrongRead.status, 404);
    assert.equal(JSON.stringify(notifications).includes(donor.phone), false);

    const declined = await api(unrelated, '/contact-requests', 'POST', { contactRef: donors[0].contactRef });
    assert.equal(declined.status, 201);
    await go(donorPage, '/contact-requests/inbox');
    await button(donorPage, 'Decline').click();
    await donorPage.getByText('Declined', { exact: true }).waitFor();
    assert.equal((await api(unrelated, '/contact-requests/' + declined.body.data.contact.id + '/contact')).status, 404);
  });

  await t.test('keeps support private, audits admin actions and rechecks suspension', async () => {
    await waitForSharedRateBudget(40);
    await go(requester, '/support/new');
    await label(requester, 'Category').selectOption('technical');
    await label(requester, 'Subject').fill('Synthetic rehearsal ticket');
    await label(requester, 'Message').fill('Synthetic private support question');
    await button(requester, 'Submit request').click();
    await heading(requester, 'Synthetic rehearsal ticket');
    await noOverflow(requester);
    const ticketId = new URL(requester.url()).pathname.split('/').at(-1);
    assert.equal((await api(unrelated, '/support/tickets/' + ticketId)).status, 404);
    await go(adminPage, '/admin/support/' + ticketId);
    await heading(adminPage, 'Synthetic rehearsal ticket');
    await label(adminPage, 'Response to ticket owner').fill('Synthetic private support reply');
    await button(adminPage, 'Send response').click();
    await adminPage.getByText('Synthetic private support reply', { exact: true }).waitFor();
    await requester.reload();
    await requester.getByText('Synthetic private support reply', { exact: true }).waitFor();
    await noOverflow(adminPage);
    await go(adminPage, '/admin/users');
    await heading(adminPage, 'User management');
    assert.equal((await api(adminPage, '/admin/users/' + other.id + '/suspend', 'POST', { reason: 'Synthetic rehearsal' })).status, 200);
    assert.equal((await api(unrelated, '/auth/me')).status, 401);
    assert.equal((await api(adminPage, '/admin/users/' + other.id + '/reactivate', 'POST')).status, 200);
    assert.equal((await api(unrelated, '/auth/me')).status, 401);
    await signIn(unrelated, other.phone);
    for (const action of ['setting.donationCooldown.change', 'bloodRequest.hide', 'supportTicket.respond', 'user.suspend', 'user.reactivate']) {
      const record = await AuditLog.findOne({ action });
      assert.equal(String(record?.actorId), admin.id, action);
      assert.equal(record.outcome.status, 'complete', action);
    }
  });

  await t.test('targets a synthetic alert and keeps browser caches and permissions private', async () => {
    await waitForSharedRateBudget(20);
    const endpoint = '/admin/emergency-alerts';
    const alert = { city, bloodGroup: 'O+', message: 'Synthetic in-app rehearsal only', confirm: true, submissionId: randomUUID() };
    assert.equal((await api(unrelated, endpoint, 'POST', alert)).status, 403);
    assert.equal((await api(adminPage, endpoint, 'POST', { ...alert, confirm: false })).status, 400);
    assert.equal((await api(adminPage, endpoint, 'POST', alert)).status, 201);
    await go(donorPage, '/notifications');
    await heading(donorPage, 'Emergency blood alert');
    assert.equal(await Notification.countDocuments({ message: alert.message }), 1);
    await go(guest, '/install');
    await heading(guest, 'Install LifeLine');
    const manifest = await guest.evaluate(async () => (
      await fetch(document.querySelector('link[rel="manifest"]').href)
    ).json());
    assert.equal(manifest.name, 'LifeLine');
    assert.equal(manifest.short_name, 'LifeLine');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    const permission = await guest.evaluate(() => Notification.permission);
    await guest.getByText('Enable Alerts', { exact: true }).click();
    await guest.getByText(/Browser push alerts are currently unavailable/).waitFor();
    assert.equal(await guest.evaluate(() => Notification.permission), permission);
    assert.equal(await guest.evaluate(async () => (await navigator.serviceWorker.ready).pushManager.getSubscription()), null);
    for (const page of [guest, requester, donorPage, adminPage]) {
      const paths = await page.evaluate(async () => {
        const keys = await caches.keys();
        return (await Promise.all(keys.map(async (key) => (await caches.open(key)).keys())))
          .flat().map((request) => new URL(request.url).pathname);
      });
      assert.ok(paths.includes('/index.html'));
      assert.ok(paths.includes('/manifest.webmanifest'));
      assert.ok(paths.includes('/icons/lifeline-192.png') && paths.includes('/icons/lifeline-512.png'));
      assert.ok(paths.every((path) => /^\/(?:assets\/|icons\/|index\.html$|manifest\.webmanifest$)/.test(path)));
      assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
    }
    assert.deepEqual(errors, []);
  });
});
