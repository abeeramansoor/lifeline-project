import { notificationKinds } from '../models/Notification.js';
import { findOwnDueCooldownReminder } from './donorCooldownService.js';
import { createNotification } from './notificationService.js';

export async function claimOwnCooldownReminder(recipientId) {
  const reference = await findOwnDueCooldownReminder(recipientId);
  if (!reference) return null;

  const kind = notificationKinds.cooldownReminder;
  const created = await createNotification({ recipientId, kind, ...reference });
  return created ? { kind } : null;
}
