import { config } from '../config/env.js';
import { bloodGroups, donorVisibilities } from '../config/donorOptions.js';
import { DonorProfile } from '../models/DonorProfile.js';
import { RequestError } from '../utils/RequestError.js';
import { approvedLocation, requireApprovedLocation } from './pilotLocationService.js';

export function donorOptions() {
  return { bloodGroups, locations: config.PILOT_LOCATIONS, visibilities: donorVisibilities };
}

export function isCompleteDonorProfile(profile) {
  return Boolean(profile && bloodGroups.includes(profile.bloodGroup) && approvedLocation(profile.city, profile.area));
}

export function publicDonorFields(profile) {
  if (profile?.visibility !== 'public' || !isCompleteDonorProfile(profile)) return null;
  const { bloodGroup, city, area } = profile;
  return { bloodGroup, city, area };
}

export function serializeDonorProfile(profile) {
  if (!profile) return null;
  const { bloodGroup, city, area, visibility } = profile;
  return {
    bloodGroup, city, area, visibility,
    complete: isCompleteDonorProfile(profile),
    publicFields: publicDonorFields(profile),
  };
}

export function findOwnProfile(userId) {
  return DonorProfile.findOne({ userId });
}

export async function createOwnProfile(userId, { bloodGroup, city, area, visibility }) {
  requireApprovedLocation(city, area);
  try {
    return await DonorProfile.create({ userId, bloodGroup, city, area, visibility });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.userId) {
      throw new RequestError(409, 'You already have a donor profile.');
    }
    throw error;
  }
}

export async function updateOwnProfile(userId, changes) {
  const profile = await findOwnProfile(userId);
  if (!profile) throw new RequestError(404, 'Create your donor profile first.');
  if (changes.city !== undefined || changes.area !== undefined) {
    requireApprovedLocation(changes.city ?? profile.city, changes.area ?? profile.area);
  }

  const { bloodGroup, city, area, visibility } = changes;
  profile.set({
    bloodGroup: bloodGroup ?? profile.bloodGroup,
    city: city ?? profile.city,
    area: area ?? profile.area,
    visibility: visibility ?? profile.visibility,
  });
  try {
    return await profile.save();
  } catch (error) {
    if (error.name === 'VersionError') {
      throw new RequestError(409, 'Your profile changed. Reload it and try again.');
    }
    throw error;
  }
}
