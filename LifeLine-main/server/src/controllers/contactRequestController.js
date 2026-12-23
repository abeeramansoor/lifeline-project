import {
  createContactRequest, decideContactRequest, listInbox, listSentRequests, retrieveConsentedPhone,
} from '../services/contactRequestService.js';

export async function createContact(request, response) {
  const data = await createContactRequest(request.user.id, response.locals.validated.body);
  return response.status(201).json({ success: true, data });
}

export async function getInbox(request, response) {
  const data = await listInbox(request.user.id, response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function getSentRequests(request, response) {
  const data = await listSentRequests(request.user.id, response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function decideContact(request, response) {
  const { params, body } = response.locals.validated;
  const data = await decideContactRequest(request.user.id, params.contactId, body);
  return response.json({ success: true, data });
}

export async function getConsentedContact(request, response) {
  const { contactId } = response.locals.validated.params;
  const data = await retrieveConsentedPhone(request.user.id, contactId);
  return response.json({ success: true, data });
}
