import { z } from 'zod';
import { approvedCooldownPolicy } from '../config/cooldownPolicy.js';

export const cooldownSettingChange = z.discriminatedUnion('enabled', [
  z.strictObject({
    enabled: z.literal(true),
    version: approvedCooldownPolicy.shape.version,
    reviewedPolicy: approvedCooldownPolicy.optional(),
    confirm: z.literal(true),
  }),
  z.strictObject({ enabled: z.literal(false), confirm: z.literal(true) }),
]);
