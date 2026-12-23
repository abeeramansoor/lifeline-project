import { z } from 'zod';
import { pageLimitParameter, pageParameter } from './pagination.js';

export const notificationListQuery = z.strictObject({
  page: pageParameter,
  limit: pageLimitParameter,
});

export const notificationParams = z.strictObject({
  notificationId: z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid notification ID.'),
});
