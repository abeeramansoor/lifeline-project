import { countUnreadNotifications, listNotifications, markNotificationRead } from '../services/notificationService.js';

export async function getNotifications(request, response) {
  const data = await listNotifications(request.user.id, response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function getUnreadCount(request, response) {
  const count = await countUnreadNotifications(request.user.id);
  return response.json({ success: true, data: { count } });
}

export async function readNotification(request, response) {
  const { notificationId } = response.locals.validated.params;
  const notification = await markNotificationRead(request.user.id, notificationId);
  return response.json({ success: true, data: { notification } });
}
