import mongoose from 'mongoose';

export function connectDatabase(uri, { dbName } = {}) {
  return mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 3000 });
}

export function disconnectDatabase() {
  return mongoose.disconnect();
}

export async function pingDatabase() {
  if (mongoose.connection.readyState !== 1) return false;

  try {
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2000 });
    return true;
  } catch {
    return false;
  }
}
