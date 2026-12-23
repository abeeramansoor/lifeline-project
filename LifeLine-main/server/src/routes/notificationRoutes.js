import { Router } from 'express';
import { z } from 'zod';
import { getNotifications, getUnreadCount, readNotification } from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { notificationListQuery, notificationParams } from '../validators/notificationValidators.js';

const empty = z.strictObject({});
const body = empty.optional();

export const notificationRoutes = Router();
notificationRoutes.use(authenticate);
notificationRoutes.get('/', validate({ params: empty, query: notificationListQuery, body }), getNotifications);
notificationRoutes.get('/unread-count', validate({ params: empty, query: empty, body }), getUnreadCount);
notificationRoutes.patch('/:notificationId/read', validate({ params: notificationParams, query: empty, body }), readNotification);
