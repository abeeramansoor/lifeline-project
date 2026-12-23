import { DonorProfile } from '../models/DonorProfile.js';
import { User } from '../models/User.js';
import { RequestError } from '../utils/RequestError.js';
import { isCompleteDonorProfile } from './donorProfileService.js';
import { beginAudit, finishAudit } from './auditService.js';

const accountFields = 'roles status createdAt';

function accountSummary(user) {
  const { id, roles, status, createdAt } = user;
  return { id, roles, status, createdAt };
}

export async function listAdminUsers({ q, status, role, page, limit }) {
  const filter = { ...q, ...(status ? { status } : {}), ...(role ? { roles: role } : {}) };
  const [users, totalResults] = await Promise.all([
    User.find(filter).select(accountFields).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return {
    users: users.map(accountSummary),
    pagination: { page, limit, totalResults, totalPages: Math.ceil(totalResults / limit) },
  };
}

async function accountDetail(user, actorId) {
  const profile = user.roles.includes('donor')
    ? await DonorProfile.findOne({ userId: user.id }).select('bloodGroup city area').lean() : null;
  return {
    ...accountSummary(user),
    donorProfileStatus: profile ? (isCompleteDonorProfile(profile) ? 'complete' : 'incomplete') : null,
    canChangeStatus: actorId !== user.id && !user.roles.includes('admin'),
  };
}

async function findAccount(userId) {
  const user = await User.findById(userId).select(accountFields + ' +statusAuditId');
  if (!user) throw new RequestError(404, 'User account not found.');
  return user;
}

export async function getAdminUser(actorId, userId) {
  return accountDetail(await findAccount(userId), actorId);
}

export async function changeAccountStatus(actorId, userId, status, reason) {
  if (actorId === userId) throw new RequestError(403, 'You cannot change your own account status.');
  const user = await findAccount(userId);
  if (user.roles.includes('admin')) throw new RequestError(403, 'Administrator accounts are protected from status changes.');

  // The standalone database cannot commit both collections in a transaction. The audit intent
  // precedes the user write, and the user links to the applied audit so a retry can finish it.
  if (user.statusAuditId) await finishAudit(user.statusAuditId, 'complete');
  if (user.status === status) return accountDetail(user, actorId);

  const action = status === 'suspended' ? 'user.suspend' : 'user.reactivate';
  const audit = await beginAudit({
    actorId, action, resourceId: userId,
  });
  const updated = await User.findOneAndUpdate(
    { _id: userId, status: user.status, roles: { $ne: 'admin' }, statusAuditId: user.statusAuditId ?? null },
    {
      $set: { status, statusAuditId: audit._id, ...(reason ? { lastSuspensionReason: reason } : {}) },
      ...(status === 'suspended' ? { $inc: { accessVersion: 1 } } : {}),
    },
    { returnDocument: 'after', runValidators: true },
  ).select(accountFields);
  await finishAudit(audit._id, updated ? 'complete' : 'conflict');
  if (!updated) throw new RequestError(409, 'The account changed. Refresh the page and try again.');
  return accountDetail(updated, actorId);
}
