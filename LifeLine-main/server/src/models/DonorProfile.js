import mongoose from 'mongoose';
import { bloodGroups, donorVisibilities } from '../config/donorOptions.js';

const donorProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, immutable: true },
  bloodGroup: { type: String, enum: bloodGroups, required: true },
  city: { type: String, trim: true, maxlength: 80, required: true },
  area: { type: String, trim: true, maxlength: 80, required: true },
  visibility: { type: String, enum: donorVisibilities, default: 'private', required: true },
}, { timestamps: true, autoCreate: false, autoIndex: false, optimisticConcurrency: true });

donorProfileSchema.index({ createdAt: -1, _id: -1 }, { partialFilterExpression: { visibility: 'public' } });

export const DonorProfile = mongoose.model('DonorProfile', donorProfileSchema);
