import { z } from 'zod';
import { bloodGroups, locationName } from '../config/donorOptions.js';
import { notificationMessageMaxLength } from '../models/Notification.js';
import { pageLimitParameter, pageParameter } from './pagination.js';
import { containsContactDetails } from './publicText.js';

const targetFields = {
  city: locationName,
  bloodGroup: z.enum(bloodGroups).optional(),
};

export const emergencyAlertPreview = z.strictObject(targetFields);
export const emergencyAlertInput = z.strictObject({
  ...targetFields,
  message: z.string().trim().min(1, 'Enter an alert message.').max(notificationMessageMaxLength)
    .refine((value) => !containsContactDetails(value.normalize('NFKC')
      .replace(/\p{Cf}/gu, '').replace(/\p{Nd}/gu, '0').replace(/\s/gu, ' ')),
    'Leave phone numbers and email addresses out of the alert.'),
  submissionId: z.uuidv4(),
  confirm: z.literal(true, 'Confirm the in-app alert before sending.'),
});

export const emergencyAlertHistory = z.strictObject({
  page: pageParameter,
  limit: pageLimitParameter,
});

export const emergencyAlertRetry = z.strictObject({ confirm: z.literal(true) });
export const emergencyAlertParams = z.strictObject({
  alertId: z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid alert ID.'),
});
