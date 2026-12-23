import mongoose from 'mongoose';
import { bloodGroups } from '../config/donorOptions.js';
import { notificationMessageMaxLength } from './Notification.js';

const alertSchema = new mongoose.Schema({
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  submissionId: { type: String, required: true, immutable: true },
  message: { type: String, maxlength: notificationMessageMaxLength, required: true, immutable: true },
  city: { type: String, required: true, immutable: true },
  bloodGroup: { type: String, enum: bloodGroups, immutable: true },
  status: { type: String, enum: ['processing', 'partial', 'complete'], default: 'processing', required: true },
  createdCount: { type: Number, min: 0, default: null },
  failedCount: { type: Number, min: 0, default: null },
}, { timestamps: true, autoCreate: false, autoIndex: false });

alertSchema.index({ senderId: 1, submissionId: 1 }, { unique: true });
alertSchema.index({ createdAt: -1, _id: -1 });

export const EmergencyAlert = mongoose.model('EmergencyAlert', alertSchema);
