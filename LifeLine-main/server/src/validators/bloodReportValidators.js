import { z } from 'zod';
import { bloodModerationActions, bloodReportReasons, bloodReportStatuses } from '../models/AbuseReport.js';
import { bloodRequestStatuses } from '../models/BloodRequest.js';
import { pageLimitParameter, pageParameter } from './pagination.js';
import { containsContactDetails } from './publicText.js';

const note = z.string().trim().min(1).max(240).refine(
  (value) => !containsContactDetails(value.normalize('NFKC')
    .replace(/\p{Cf}/gu, '').replace(/\p{Nd}/gu, '0').replace(/\s/gu, ' ')),
  'Leave phone numbers and email addresses out of this field.',
);

export const bloodReportInput = z.strictObject({ reason: z.enum(bloodReportReasons), explanation: note.optional() });
export const moderationListQuery = z.strictObject({
  status: z.enum(bloodReportStatuses).optional(),
  requestStatus: z.enum(bloodRequestStatuses).optional(),
  page: pageParameter,
  limit: pageLimitParameter,
});
export const moderationParams = z.strictObject({
  reportId: z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid report ID.'),
});
export const moderationDecision = z.strictObject({
  action: z.enum(bloodModerationActions),
  reason: note.optional(),
  confirm: z.literal(true),
});
