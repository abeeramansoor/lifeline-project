import mongoose from 'mongoose';

const contactRequestSchema = new mongoose.Schema({
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'DonorProfile', required: true, immutable: true },
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'BloodRequest', default: null, immutable: true },
  status: { type: String, enum: ['PENDING', 'ACCEPTED', 'DECLINED'], default: 'PENDING', required: true },
  decidedAt: Date,
  phoneConsentedAt: { type: Date, select: false },
  phoneConsentDigest: { type: String, select: false },
}, { timestamps: true, autoCreate: false, autoIndex: false });

contactRequestSchema.index(
  { requesterId: 1, donorId: 1, requestId: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } },
);
contactRequestSchema.index({ donorId: 1, createdAt: -1, _id: -1 });
contactRequestSchema.index({ requesterId: 1, createdAt: -1, _id: -1 });

export const ContactRequest = mongoose.model('ContactRequest', contactRequestSchema);
