import { z } from 'zod';
import { bloodGroups, donorVisibilities, locationName } from '../config/donorOptions.js';

export const donorProfileInput = z.strictObject({
  bloodGroup: z.enum(bloodGroups),
  city: locationName,
  area: locationName,
  visibility: z.enum(donorVisibilities).optional(),
});

export const donorProfilePatch = donorProfileInput.partial().refine(
  (changes) => Object.keys(changes).length > 0,
  'Provide at least one profile field to update.',
);
