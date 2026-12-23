import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import {
  changeBloodRequestStatus, createBloodRequest, getOwnBloodRequest, getOwnBloodRequests,
  getPublicBloodRequest, getPublicBloodRequests,
} from '../controllers/bloodRequestController.js';
import { reportBloodRequest } from '../controllers/bloodReportController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { bloodReportInput } from '../validators/bloodReportValidators.js';
import {
  bloodRequestInput, bloodRequestListQuery, bloodRequestParams, bloodRequestStatusChange,
} from '../validators/bloodRequestValidators.js';

export const bloodRequestRoutes = Router();
const empty = z.strictObject({});
const listInput = validate({ params: empty, query: bloodRequestListQuery, body: empty.optional() });
const detailInput = validate({ params: bloodRequestParams, query: empty, body: empty.optional() });

bloodRequestRoutes.get('/', listInput, getPublicBloodRequests);
bloodRequestRoutes.post('/', authenticate, authorize('requester'),
  validate({ params: empty, query: empty, body: bloodRequestInput }), createBloodRequest);
bloodRequestRoutes.get('/me', authenticate, listInput, getOwnBloodRequests);
bloodRequestRoutes.get('/me/:requestId', authenticate, detailInput, getOwnBloodRequest);
bloodRequestRoutes.get('/:requestId', detailInput, getPublicBloodRequest);
bloodRequestRoutes.patch('/:requestId/status', authenticate,
  validate({ params: bloodRequestParams, query: empty, body: bloodRequestStatusChange }), changeBloodRequestStatus);

const limitReports = rateLimit({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: (request) => request.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many reports. Try again shortly.' },
});
bloodRequestRoutes.post('/:requestId/reports', authenticate, limitReports,
  validate({ params: bloodRequestParams, query: empty, body: bloodReportInput }), reportBloodRequest);
