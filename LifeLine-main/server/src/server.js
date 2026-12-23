import { once } from 'node:events';
import { app } from './app.js';
import { config } from './config/env.js';
import { connectDatabase, disconnectDatabase, pingDatabase } from './config/db.js';
import { AbuseReport } from './models/AbuseReport.js';
import { AccountRequest } from './models/AccountRequest.js';
import { AuditLog } from './models/AuditLog.js';
import { BloodRequest } from './models/BloodRequest.js';
import { ContactRequest } from './models/ContactRequest.js';
import { Donation } from './models/Donation.js';
import { DonorProfile } from './models/DonorProfile.js';
import { EmergencyAlert } from './models/EmergencyAlert.js';
import { legacyReminderIndex, Notification } from './models/Notification.js';
import { SupportTicket } from './models/SupportTicket.js';
import { User } from './models/User.js';

try {
  await connectDatabase(config.MONGODB_URI);
  if (!(await pingDatabase())) throw new Error('Database ping failed.');
  await Promise.all([
    User.createIndexes(),
    SupportTicket.createIndexes(),
    AccountRequest.createIndexes(),
    AbuseReport.createIndexes(),
    BloodRequest.createIndexes(),
    ContactRequest.createIndexes(),
    DonorProfile.createIndexes(),
    Donation.createIndexes(),
    Notification.createIndexes(),
    EmergencyAlert.createIndexes(),
    AuditLog.createCollection(),
  ]);

  // The replacement is in place before removing the old index, which matched every notification kind.
  try {
    await Notification.collection.dropIndex(legacyReminderIndex);
  } catch (error) {
    if (error.code !== 27) throw error;
  }

  const server = app.listen(config.PORT, config.HOST);
  await once(server, 'listening');
  console.log(`LifeLine API listening on http://${config.HOST}:${config.PORT}`);

  function shutdown() {
    server.close(async (error) => {
      try {
        await disconnectDatabase();
        if (error) process.exitCode = 1;
      } catch {
        console.error('Database shutdown failed.');
        process.exitCode = 1;
      }
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error(`API startup failed (${error.code || error.name}). Check MongoDB and the configured address.`);
  await disconnectDatabase();
  process.exitCode = 1;
}
