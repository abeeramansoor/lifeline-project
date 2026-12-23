import { z } from 'zod';
import { donorContactReferencePattern } from '../utils/donorContactReference.js';
import { bloodRequestParams } from './bloodRequestValidators.js';
import { pageLimitParameter, pageParameter } from './pagination.js';

export const contactRequestInput = z.strictObject({
  contactRef: z.string().regex(donorContactReferencePattern, 'Enter a valid donor reference.'),
  requestId: bloodRequestParams.shape.requestId.optional(),
});

export const contactRequestParams = z.strictObject({
  contactId: z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid contact request ID.'),
});

export const contactRequestListQuery = z.strictObject({
  page: pageParameter,
  limit: pageLimitParameter,
});

export const contactRequestDecision = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('ACCEPTED'), consentToSharePhone: z.literal(true) }),
  z.strictObject({ status: z.literal('DECLINED') }),
]);
