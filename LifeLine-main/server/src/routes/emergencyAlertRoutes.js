import { Router } from 'express';
import { z } from 'zod';
import { getAlertHistory, previewAlert, retryAlert, sendAlert } from '../controllers/emergencyAlertController.js';
import { validate } from '../middleware/validate.js';
import {
  emergencyAlertHistory, emergencyAlertInput, emergencyAlertParams, emergencyAlertPreview, emergencyAlertRetry,
} from '../validators/emergencyAlertValidators.js';

const empty = z.strictObject({});

export const emergencyAlertRoutes = Router();
emergencyAlertRoutes.get('/', validate({ params: empty, query: emergencyAlertHistory, body: empty.optional() }), getAlertHistory);
emergencyAlertRoutes.get('/preview', validate({ params: empty, query: emergencyAlertPreview, body: empty.optional() }), previewAlert);
emergencyAlertRoutes.post('/', validate({ params: empty, query: empty, body: emergencyAlertInput }), sendAlert);
emergencyAlertRoutes.post('/:alertId/retry', validate({
  params: emergencyAlertParams, query: empty, body: emergencyAlertRetry,
}), retryAlert);
