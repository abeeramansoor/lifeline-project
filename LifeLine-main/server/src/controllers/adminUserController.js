import { changeAccountStatus, getAdminUser, listAdminUsers } from '../services/adminUserService.js';

export async function listUsers(_request, response) {
  const data = await listAdminUsers(response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function getUser(request, response) {
  const { userId } = response.locals.validated.params;
  const user = await getAdminUser(request.user.id, userId);
  return response.json({ success: true, data: { user } });
}

export async function suspendUser(request, response) {
  const { params, body } = response.locals.validated;
  const user = await changeAccountStatus(request.user.id, params.userId, 'suspended', body.reason);
  return response.json({ success: true, data: { user } });
}

export async function reactivateUser(request, response) {
  const { userId } = response.locals.validated.params;
  const user = await changeAccountStatus(request.user.id, userId, 'active');
  return response.json({ success: true, data: { user } });
}
