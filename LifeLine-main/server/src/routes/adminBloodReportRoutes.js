import { Router } from 'express';
import { z } from 'zod';
import { decideReport, getReport, listReports } from '../controllers/bloodReportController.js';
import { validate } from '../middleware/validate.js';
import { moderationDecision, moderationListQuery, moderationParams } from '../validators/bloodReportValidators.js';

const empty = z.strictObject({});
const target = { params: moderationParams, query: empty };

export const adminBloodReportRoutes = Router();
adminBloodReportRoutes.get('/', validate({ params: empty, query: moderationListQuery, body: empty.optional() }), listReports);
adminBloodReportRoutes.get('/:reportId', validate({ ...target, body: empty.optional() }), getReport);
adminBloodReportRoutes.post('/:reportId/decision', validate({ ...target, body: moderationDecision }), decideReport);
