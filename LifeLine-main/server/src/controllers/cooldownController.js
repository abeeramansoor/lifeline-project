import { changeCooldownSetting, readCooldownSetting } from '../services/cooldownSettingService.js';
import { claimOwnCooldownReminder } from '../services/cooldownReminderService.js';
import { getOwnCooldown } from '../services/donorCooldownService.js';

export async function getCooldownSetting(_request, response) {
  return response.json({ success: true, data: await readCooldownSetting() });
}

export async function updateCooldownSetting(request, response) {
  const setting = await changeCooldownSetting(request.user.id, response.locals.validated.body);
  return response.json({ success: true, data: { setting } });
}

export async function getDonorCooldown(request, response) {
  const cooldown = await getOwnCooldown(request.user.id);
  return response.json({ success: true, data: { cooldown } });
}

export async function claimDonorCooldownReminder(request, response) {
  const reminder = await claimOwnCooldownReminder(request.user.id);
  return response.json({ success: true, data: { reminder } });
}
