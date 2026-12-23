import mongoose from 'mongoose';

export const donationPlaceMaxLength = 120;

const donationSchema = new mongoose.Schema({
  donorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DonorProfile',
    required: true,
    immutable: true,
  },
  donationDate: { type: Date, required: true },
  place: { type: String, trim: true, required: true, maxlength: donationPlaceMaxLength },
  confirmationStatus: {
    type: String,
    enum: ['unconfirmed', 'confirmed'],
    default: 'unconfirmed',
    required: true,
  },
}, { timestamps: true, autoCreate: false, autoIndex: false });

donationSchema.index({ donorId: 1, donationDate: -1, _id: -1 });

export const Donation = mongoose.model('Donation', donationSchema);
