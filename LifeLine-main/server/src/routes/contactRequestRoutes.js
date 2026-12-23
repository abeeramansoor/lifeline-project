import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import {
  createContact, decideContact, getConsentedContact, getInbox, getSentRequests,
} from '../controllers/contactRequestController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  contactRequestDecision, contactRequestInput, contactRequestListQuery, contactRequestParams,
} from '../validators/contactRequestValidators.js';

export const contactRequestRoutes = Router();
const empty = z.strictObject({});
const requesterOnly = authorize('requester');
const donorOnly = authorize('donor');
const listInput = validate({ params: empty, query: contactRequestListQuery, body: empty.optional() });
const limitCreation = rateLimit({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: (request) => request.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many contact requests. Try again shortly.' },
});

contactRequestRoutes.use(authenticate);
contactRequestRoutes.post('/', requesterOnly,
  validate({ params: empty, query: empty, body: contactRequestInput }), limitCreation, createContact);
contactRequestRoutes.get('/inbox', donorOnly, listInput, getInbox);
contactRequestRoutes.get('/sent', requesterOnly, listInput, getSentRequests);
contactRequestRoutes.patch('/:contactId/decision', donorOnly,
  validate({ params: contactRequestParams, query: empty, body: contactRequestDecision }), decideContact);
contactRequestRoutes.get('/:contactId/contact', requesterOnly,
  validate({ params: contactRequestParams, query: empty, body: empty.optional() }), getConsentedContact);
