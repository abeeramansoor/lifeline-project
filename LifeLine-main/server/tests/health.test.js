import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { app } from '../src/app.js';
import { config } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';

test('health reflects whether the API can reach MongoDB', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await disconnectDatabase();
  });

  const url = `http://127.0.0.1:${server.address().port}/api/health`;
  const unavailable = await fetch(url);
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).success, false);

  await connectDatabase(config.MONGODB_URI);
  const available = await fetch(url);
  assert.equal(available.status, 200);
  assert.equal(available.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await available.json(), {
    success: true,
    data: { status: 'ok', database: 'connected' },
  });
});
