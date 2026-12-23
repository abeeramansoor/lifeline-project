import { AccountRequest } from '../models/AccountRequest.js';
import { User } from '../models/User.js';

async function createRequest(user, kind) {
  try {
    return await AccountRequest.create({ user, kind });
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.user || !error.keyPattern?.kind) throw error;
    return AccountRequest.findOne({ user, kind }).orFail();
  }
}

export async function requestPasswordReset(phone) {
  const user = await User.exists({ phone, status: 'active' });
  if (user) await createRequest(user._id, 'password-reset');
}

export function requestAccountDeletion(userId) {
  return createRequest(userId, 'deletion');
}

export function findDeletionRequest(userId) {
  return AccountRequest.findOne({ user: userId, kind: 'deletion' });
}
