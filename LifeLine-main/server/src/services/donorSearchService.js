import { config } from '../config/env.js';
import { Donation } from '../models/Donation.js';
import { DonorProfile } from '../models/DonorProfile.js';
import { User } from '../models/User.js';
import { createDonorContactReference } from '../utils/donorContactReference.js';
import { readActiveCooldownPolicy } from './cooldownSettingService.js';
import { calculateDonorCooldown } from './donorCooldownService.js';
import { publicDonorFields } from './donorProfileService.js';
import { pakistanDateOnly } from './donationService.js';

async function eligibleDonorBatch(profiles, policy, asOfDate) {
  const candidates = profiles.map((profile) => ({ profile, fields: publicDonorFields(profile) }))
    .filter(({ fields }) => fields !== null);
  if (!candidates.length) return [];

  const users = await User.find({
    _id: { $in: candidates.map(({ profile }) => profile.userId) },
    status: 'active',
    roles: 'donor',
  }).select('_id').lean();

  const activeUsers = new Set(users.map(({ _id }) => String(_id)));
  const activeCandidates = candidates.filter(({ profile }) => activeUsers.has(String(profile.userId)));
  if (!activeCandidates.length) return [];

  const records = await Donation.find({
    donorId: { $in: activeCandidates.map(({ profile }) => profile._id) },
  }).select('donorId donationDate confirmationStatus -_id').lean();

  const donationsByDonor = new Map();
  for (const record of records) {
    const donor = String(record.donorId);
    if (!donationsByDonor.has(donor)) donationsByDonor.set(donor, []);
    donationsByDonor.get(donor).push(record);
  }

  return activeCandidates.filter(({ profile }) => {
    const records = donationsByDonor.get(String(profile._id)) ?? [];
    return calculateDonorCooldown(records, policy, asOfDate).status === 'cooldown_elapsed';
  });
}

const searchProjection = '_id userId bloodGroup city area visibility';

export async function findSearchableDonor(profileId) {
  const policy = await readActiveCooldownPolicy();
  if (!policy || !config.PILOT_LOCATIONS.length) return null;

  const profile = await DonorProfile.findById(profileId).select(searchProjection).lean();
  const [match] = await eligibleDonorBatch([profile], policy, pakistanDateOnly());
  return match?.profile ?? null;
}

export async function forEachEligibleDonorBatch(filters, visit) {
  const policy = await readActiveCooldownPolicy();
  if (!policy) return 'policy_not_configured';
  if (!config.PILOT_LOCATIONS.length) return 'locations_not_configured';

  const asOfDate = pakistanDateOnly();
  const profiles = DonorProfile.find({ visibility: 'public', ...filters })
    .select(searchProjection)
    .sort({ createdAt: -1, _id: -1 })
    .lean().cursor();
  try {
    await profiles.eachAsync(async (batch) => {
      const eligible = await eligibleDonorBatch(batch, policy, asOfDate);
      if (eligible.length) await visit(eligible);
    }, { batchSize: 100 });
  } finally {
    await profiles.close();
  }
  return 'ready';
}

export async function searchDonors({ page, limit, ...filters }) {
  const pagination = { page, limit, totalResults: 0, totalPages: 0 };
  const offset = (page - 1) * limit;
  const donors = [];
  const status = await forEachEligibleDonorBatch(filters, (batch) => {
    for (const { profile, fields } of batch) {
      if (pagination.totalResults >= offset && donors.length < limit) {
        donors.push({ ...fields, contactRef: createDonorContactReference(profile._id) });
      }
      pagination.totalResults += 1;
    }
  });

  pagination.totalPages = Math.ceil(pagination.totalResults / limit);
  return { status, donors, pagination };
}
