import { z } from 'zod';
import { supportCategories, supportMessageMaxLength, supportStatuses, supportSubjectMaxLength } from '../models/SupportTicket.js';
import { pageLimitParameter, pageParameter } from './pagination.js';

const paging = { page: pageParameter, limit: pageLimitParameter };
const category = z.enum(supportCategories);
const status = z.enum(supportStatuses);
const message = z.string().trim().min(1, 'Enter a message.').max(supportMessageMaxLength);

export const supportTicketQuery = z.strictObject(paging);
export const adminSupportTicketQuery = z.strictObject({ ...paging, category: category.optional(), status: status.optional() });
export const supportTicketParams = z.strictObject({
  ticketId: z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid ticket ID.'),
});
export const supportTicketInput = z.strictObject({
  category,
  subject: z.string().trim().min(1, 'Enter a subject.').max(supportSubjectMaxLength),
  message,
});
export const supportTicketStatusInput = z.strictObject({ status, confirm: z.literal(true) });
export const supportTicketResponseInput = z.strictObject({ message, submissionId: z.uuidv4() });
