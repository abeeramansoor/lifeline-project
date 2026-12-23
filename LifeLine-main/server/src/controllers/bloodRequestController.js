import {
  closeOrFulfillRequest, createOwnRequest, getOwnRequest, getPublicRequest, listOwnRequests, listPublicRequests,
} from '../services/bloodRequestService.js';

export async function createBloodRequest(request, response) {
  const record = await createOwnRequest(request.user.id, response.locals.validated.body);
  return response.status(201).json({ success: true, data: { request: record } });
}

export async function getPublicBloodRequests(_request, response) {
  response.set('Cache-Control', 'no-store');
  const data = await listPublicRequests(response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function getPublicBloodRequest(_request, response) {
  response.set('Cache-Control', 'no-store');
  const { requestId } = response.locals.validated.params;
  return response.json({ success: true, data: { request: await getPublicRequest(requestId) } });
}

export async function getOwnBloodRequests(request, response) {
  const data = await listOwnRequests(request.user.id, response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function getOwnBloodRequest(request, response) {
  const { requestId } = response.locals.validated.params;
  return response.json({ success: true, data: { request: await getOwnRequest(request.user.id, requestId) } });
}

export async function changeBloodRequestStatus(request, response) {
  const { params, body } = response.locals.validated;
  const record = await closeOrFulfillRequest(request.user, params.requestId, body.status);
  return response.json({ success: true, data: { request: record } });
}
