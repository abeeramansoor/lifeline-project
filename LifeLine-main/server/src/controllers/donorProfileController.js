import {
  createOwnProfile, donorOptions, findOwnProfile, serializeDonorProfile, updateOwnProfile,
} from '../services/donorProfileService.js';
import { searchDonors } from '../services/donorSearchService.js';

export async function getDonorSearch(_request, response) {
  response.set('Cache-Control', 'no-store');
  const data = await searchDonors(response.locals.validated.query);
  return response.json({ success: true, data });
}

export function getDonorSearchOptions(_request, response) {
  const { bloodGroups, locations } = donorOptions();
  response.set('Cache-Control', 'no-store');
  return response.json({ success: true, data: { bloodGroups, locations } });
}

export function getDonorOptions(_request, response) {
  return response.json({ success: true, data: donorOptions() });
}

export async function getOwnProfile(request, response) {
  const profile = await findOwnProfile(request.user.id);
  return response.json({ success: true, data: { profile: serializeDonorProfile(profile) } });
}

export async function createProfile(request, response) {
  const profile = await createOwnProfile(request.user.id, response.locals.validated.body);
  return response.status(201).json({ success: true, data: { profile: serializeDonorProfile(profile) } });
}

export async function updateProfile(request, response) {
  const profile = await updateOwnProfile(request.user.id, response.locals.validated.body);
  return response.json({ success: true, data: { profile: serializeDonorProfile(profile) } });
}
