import { Router } from 'express';
import { z } from 'zod';
import { getCooldownSetting, updateCooldownSetting } from '../controllers/cooldownController.js';
import { validate } from '../middleware/validate.js';
import { cooldownSettingChange } from '../validators/cooldownValidators.js';

export const adminSettingRoutes = Router();
const empty = z.strictObject({});
const noParameters = { params: empty, query: empty };

adminSettingRoutes.route('/donation-cooldown')
  .get(validate({ ...noParameters, body: empty.optional() }), getCooldownSetting)
  .put(validate({ ...noParameters, body: cooldownSettingChange }), updateCooldownSetting);
