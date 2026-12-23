import {
  findDeletionRequest,
  requestAccountDeletion,
  requestPasswordReset,
} from '../services/accountRequestService.js';

export async function submitPasswordReset(_request, response) {
  await requestPasswordReset(response.locals.validated.body.phone);
  return response.status(202).json({
    success: true,
    data: {},
    message: 'If the account is eligible, your request has been recorded for admin review.',
  });
}

function deletionStatus(record) {
  return record ? { status: 'pending', requestedAt: record.requestedAt } : null;
}

export async function getDeletionRequest(request, response) {
  const record = await findDeletionRequest(request.user.id);
  return response.json({ success: true, data: { request: deletionStatus(record) } });
}

export async function submitDeletionRequest(request, response) {
  const record = await requestAccountDeletion(request.user.id);
  return response.status(202).json({
    success: true,
    data: { request: deletionStatus(record) },
    message: 'Account deletion request recorded for admin review.',
  });
}
