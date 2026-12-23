import { Router } from 'express';
import { z } from 'zod';
import { getDeletionRequest, submitDeletionRequest } from '../controllers/accountRequestController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';

export const accountRoutes = Router();
const empty = z.strictObject({});
const noInput = validate({ params: empty, query: empty, body: empty.optional() });

accountRoutes.route('/deletion-request')
  .get(authenticate, noInput, getDeletionRequest)
  .post(authenticate, noInput, submitDeletionRequest);
