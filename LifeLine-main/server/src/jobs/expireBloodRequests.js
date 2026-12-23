import { connectDatabase, disconnectDatabase } from '../config/db.js';

try {
  const { config } = await import('../config/env.js');
  const { expireBloodRequests } = await import('../services/bloodRequestService.js');
  await connectDatabase(config.MONGODB_URI);
  const count = await expireBloodRequests();
  console.log(`[${new Date().toISOString()}] Blood request expiry completed. Expired: ${count}.`);
} catch {
  console.error(`[${new Date().toISOString()}] Blood request expiry failed.`);
  process.exitCode = 1;
} finally {
  try {
    await disconnectDatabase();
  } catch {
    console.error(`[${new Date().toISOString()}] Blood request expiry database disconnect failed.`);
    process.exitCode = 1;
  }
}
