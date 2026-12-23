import { z } from 'zod';
import { accountStatuses, userRoles } from '../models/User.js';
import { normalizePhone } from '../utils/normalizePhone.js';
import { pageLimitParameter, pageParameter } from './pagination.js';
import { containsContactDetails } from './publicText.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const searchTerm = z.string().trim().max(254).transform((term, context) => {
  if (!term) return undefined;
  if (objectId.safeParse(term).success) return { _id: term };
  const phone = normalizePhone(term);
  if (phone) return { phone };
  if (z.email().safeParse(term).success) return { email: term.toLowerCase() };
  context.addIssue({ code: 'custom', message: 'Enter a full account ID, mobile number, or email address.' });
  return z.NEVER;
});

export const adminUserQuery = z.strictObject({
  q: searchTerm.optional(),
  status: z.enum(accountStatuses).optional(),
  role: z.enum(userRoles).optional(),
  page: pageParameter,
  limit: pageLimitParameter,
});

export const adminUserParams = z.strictObject({ userId: objectId.transform((id) => id.toLowerCase()) });
export const suspensionInput = z.strictObject({
  reason: z.string().trim().min(1, 'Enter a reason for suspension.').max(240)
    .refine((reason) => !containsContactDetails(reason.normalize('NFKC')
      .replace(/\p{Cf}/gu, '').replace(/\p{Nd}/gu, '0').replace(/\s/gu, ' ')),
    'Leave phone numbers and email addresses out of the reason.'),
});
