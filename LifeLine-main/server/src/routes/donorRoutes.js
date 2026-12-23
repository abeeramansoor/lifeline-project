import { Router } from 'express';
import { z } from 'zod';
import { claimDonorCooldownReminder, getDonorCooldown } from '../controllers/cooldownController.js';
import {
  createProfile, getDonorOptions, getDonorSearch, getDonorSearchOptions, getOwnProfile, updateProfile,
} from '../controllers/donorProfileController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { donorProfileInput, donorProfilePatch } from '../validators/donorValidators.js';
import { donorSearchQuery } from '../validators/donorSearchValidators.js';

export const donorRoutes = Router();
const empty = z.strictObject({});
const noParameters = { params: empty, query: empty };
const noInput = validate({ ...noParameters, body: empty.optional() });
const donorOnly = authorize('donor');

donorRoutes.get('/search', validate({ params: empty, query: donorSearchQuery, body: empty.optional() }), getDonorSearch);
donorRoutes.get('/search/options', noInput, getDonorSearchOptions);
donorRoutes.use(authenticate, donorOnly);
donorRoutes.get('/options', noInput, getDonorOptions);
donorRoutes.get('/me/cooldown', noInput, getDonorCooldown);
donorRoutes.post('/me/cooldown-reminder/claim', noInput, claimDonorCooldownReminder);
donorRoutes.route('/me')
  .get(noInput, getOwnProfile)
  .post(validate({ ...noParameters, body: donorProfileInput }), createProfile)
  .patch(validate({ ...noParameters, body: donorProfilePatch }), updateProfile);
