import mongoose from 'mongoose';

export const bloodReportReasons = ['misleading', 'duplicate', 'inappropriate', 'suspected-abuse'];
export const bloodReportStatuses = ['open', 'dismissed', 'reviewed'];
export const bloodModerationActions = ['dismiss', 'hide', 'close'];

const abuseReportSchema = new mongoose.Schema({
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'BloodRequest', required: true, immutable: true },
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true, select: false },
  reason: { type: String, enum: bloodReportReasons, required: true, immutable: true },
  explanation: { type: String, maxlength: 240, immutable: true },
  status: { type: String, enum: bloodReportStatuses, default: 'open', required: true },
  action: { type: String, enum: bloodModerationActions },
  auditId: { type: mongoose.Schema.Types.ObjectId, ref: 'AuditLog' },
  reviewedAt: Date,
  decisionReason: { type: String, maxlength: 240, select: false },
}, { timestamps: true, autoCreate: false, autoIndex: false });

abuseReportSchema.index({ requestId: 1, reporterId: 1 }, {
  unique: true,
  partialFilterExpression: { status: 'open' },
});
abuseReportSchema.index({ createdAt: -1, _id: -1 });
abuseReportSchema.index({ status: 1, createdAt: -1, _id: -1 });

export const AbuseReport = mongoose.model('AbuseReport', abuseReportSchema);
