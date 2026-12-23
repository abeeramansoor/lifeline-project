import mongoose from 'mongoose';

export const cooldownPolicySchema = new mongoose.Schema({
  version: { type: String, required: true },
  intervalDays: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  countUnconfirmed: { type: Boolean, required: true },
  reminderDaysAfterDonation: { type: Number, min: 1, validate: Number.isSafeInteger },
}, { _id: false });

const changeFields = {
  enabled: { type: Boolean, required: true },
  policy: { type: cooldownPolicySchema, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  changedAt: { type: Date, required: true },
};

const changeSchema = new mongoose.Schema(changeFields, { _id: false });
const appSettingSchema = new mongoose.Schema({
  _id: { type: String, enum: ['donationCooldown'], required: true },
  ...changeFields,
  revision: { type: Number, min: 1 },
  auditId: { type: mongoose.Schema.Types.ObjectId, ref: 'AuditLog', select: false },
  history: { type: [changeSchema], select: false },
}, { autoCreate: false, autoIndex: false });

export const AppSetting = mongoose.model('AppSetting', appSettingSchema);
