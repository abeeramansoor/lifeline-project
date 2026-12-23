import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { BloodRequest } from '../src/models/BloodRequest.js';
import { Notification } from '../src/models/Notification.js';
import { expireBloodRequests } from '../src/services/bloodRequestService.js';

const runFile = promisify(execFile);

test('expiry job persists only open overdue requests', async (t) => {
  const dbName = 'lifedrop_expiry_' + randomUUID();
  const MONGODB_URI = 'mongodb://127.0.0.1:27017/' + dbName;
  await connectDatabase(MONGODB_URI);
  assert.equal(mongoose.connection.name, dbName);
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await disconnectDatabase();
    }
  });
  await BloodRequest.createIndexes();

  const cutoff = new Date('2032-02-29T00:00:00.000+05:00');
  const fixture = {
    requesterId: new mongoose.Types.ObjectId(),
    hospitalLocation: 'Synthetic expiry centre',
    city: 'Fixture City',
    area: 'Fixture Area',
    bloodGroup: 'O+',
    units: 1,
  };
  const past = new Date(cutoff.getTime() - 1);
  const future = new Date(cutoff.getTime() + 1);
  const lookup = (id) => BloodRequest.findById(id).select('+statusChangedAt +statusChangedBy').lean();
  const environment = { ...process.env, MONGODB_URI, NODE_ENV: 'test' };
  const runJob = (env) => runFile(process.execPath, ['--env-file-if-exists=.env', 'src/jobs/expireBloodRequests.js'], {
    cwd: new URL('../', import.meta.url), env, timeout: 15_000,
  });

  await t.test('uses the inclusive UTC cutoff and preserves other request states and moderation', async () => {
    assert.equal(await expireBloodRequests(cutoff), 0);
    const [overdue, boundary, ...unchanged] = await BloodRequest.create([
      { deadline: past }, { deadline: cutoff }, { deadline: future },
      { deadline: past, status: 'expired', statusChangedAt: past },
      { deadline: past, status: 'fulfilled', statusChangedAt: past },
      { deadline: past, status: 'closed', statusChangedAt: past },
      { deadline: past, hiddenAt: past },
    ].map((values) => ({ ...fixture, ...values })));
    // A legacy cancellation is inert even though the API has no cancellation state.
    const { insertedId: cancelled } = await BloodRequest.collection.insertOne({
      ...fixture, deadline: past, status: 'cancelled',
    });
    const untouchedIds = [...unchanged.map(({ _id }) => _id), cancelled];
    const before = await Promise.all(untouchedIds.map(lookup));
    const counts = await Promise.all([expireBloodRequests(cutoff), expireBloodRequests(cutoff)]);
    assert.equal(counts[0] + counts[1], 2);
    const expired = await Promise.all([overdue, boundary].map(({ _id }) => lookup(_id)));
    for (const record of expired) {
      assert.equal(record.status, 'expired');
      assert.deepEqual(record.statusChangedAt, cutoff);
      assert.equal(record.statusChangedBy, undefined);
    }
    assert.deepEqual(expired.map(({ deadline }) => deadline), [past, cutoff]);
    assert.deepEqual(await Promise.all(untouchedIds.map(lookup)), before);
    assert.equal(await expireBloodRequests(cutoff), 0);
    assert.deepEqual(await Promise.all([overdue, boundary].map(({ _id }) => lookup(_id))), expired);
    assert.equal(await Notification.countDocuments(), 0);
    assert.equal(await AuditLog.countDocuments(), 0);

    // Remove the future boundary fixture before running real-clock CLI checks.
    await BloodRequest.deleteOne({ _id: unchanged[0]._id });
  });

  await t.test('scheduled command reports counts and persists expiry in different host timezones', async () => {
    for (const TZ of ['UTC', 'Asia/Karachi', 'America/Los_Angeles']) {
      const record = await BloodRequest.create({ ...fixture, deadline: new Date('2024-01-01T00:00:00.000Z') });
      const { stdout, stderr } = await runJob({ ...environment, TZ });
      assert.match(stdout, /Blood request expiry completed\. Expired: 1\./);
      assert.equal(stderr, '');
      assert.equal((await lookup(record.id)).status, 'expired');
    }
    const { stdout } = await runJob(environment);
    assert.match(stdout, /Blood request expiry completed\. Expired: 0\./);
  });

  await t.test('scheduled command fails with a nonzero exit and a credential-free log', async () => {
    const invalidUri = 'synthetic-invalid-db-configuration';
    await assert.rejects(runJob({ ...environment, MONGODB_URI: invalidUri }), (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /Blood request expiry failed\./);
      assert.ok(!error.stderr.includes(invalidUri));
      return true;
    });
  });
});
