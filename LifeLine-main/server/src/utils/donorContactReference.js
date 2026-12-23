import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { config } from '../config/env.js';

const referenceKey = hkdfSync('sha256', Buffer.from(config.JWT_SECRET, 'hex'), '', 'lifedrop/donor-contact-reference/v1', 32);
export const donorContactReferencePattern = /^[A-Za-z0-9_-]{54}$/;

export function createDonorContactReference(profileId) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', referenceKey, nonce);
  const encodedId = cipher.update(Buffer.from(String(profileId), 'hex'));
  return Buffer.concat([nonce, encodedId, cipher.final(), cipher.getAuthTag()]).toString('base64url');
}

export function readDonorContactReference(reference) {
  if (!donorContactReferencePattern.test(reference)) return null;
  const bytes = Buffer.from(reference, 'base64url');
  if (bytes.toString('base64url') !== reference) return null;

  try {
    const decipher = createDecipheriv('aes-256-gcm', referenceKey, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(24));
    return Buffer.concat([decipher.update(bytes.subarray(12, 24)), decipher.final()]).toString('hex');
  } catch {
    return null;
  }
}
