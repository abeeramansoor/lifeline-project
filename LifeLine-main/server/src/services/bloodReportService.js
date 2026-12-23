import mongoose from 'mongoose';
import { AbuseReport } from '../models/AbuseReport.js';
import { BloodRequest } from '../models/BloodRequest.js';
import { RequestError } from '../utils/RequestError.js';
import {
  bloodRequestDisplayFields, existsPublicBloodRequest, moderateRequestVisibility, serializeRequest,
} from './bloodRequestService.js';
import { beginAudit, findAudit, finishAudit } from './auditService.js';

const actions = { dismiss: 'bloodReport.dismiss', hide: 'bloodRequest.hide', close: 'bloodRequest.close' };
const reportFields = 'requestId reason explanation status action auditId reviewedAt createdAt';

export async function submitBloodReport(reporterId, requestId, { reason, explanation }) {
  if (!await existsPublicBloodRequest(requestId)) throw new RequestError(404, 'Blood request not found.');
  try {
    await AbuseReport.create({ requestId, reporterId, reason, explanation });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.reporterId) {
      throw new RequestError(409, 'You already have an open report for this request.');
    }
    throw error;
  }
}

const requestProjection = Object.fromEntries((bloodRequestDisplayFields + ' hiddenAt').split(' ').map((field) => [field, 1]));
const joinRequest = [
  { $project: { requestId: 1, reason: 1, explanation: 1, status: 1, action: 1, createdAt: 1, reviewedAt: 1 } },
  { $lookup: {
    from: BloodRequest.collection.name, localField: 'requestId', foreignField: '_id',
    pipeline: [{ $project: requestProjection }], as: 'request',
  } },
  { $unwind: '$request' },
];

function reportView(report, detail = false) {
  const { request, _id, status, action, reason, createdAt, reviewedAt } = report;
  return {
    id: String(_id), status, action: action ?? null, reason, createdAt, reviewedAt: reviewedAt ?? null,
    request: { ...serializeRequest(request), hidden: Boolean(request.hiddenAt) },
    ...(detail ? { explanation: report.explanation ?? null } : {}),
  };
}

export async function listBloodReports({ status, requestStatus, page, limit }) {
  const [{ entries, counts }] = await AbuseReport.aggregate([
    { $match: status ? { status } : {} },
    { $sort: { createdAt: -1, _id: -1 } },
    ...joinRequest,
    ...(requestStatus ? [{ $match: { 'request.status': requestStatus } }] : []),
    { $facet: { entries: [{ $skip: (page - 1) * limit }, { $limit: limit }], counts: [{ $count: 'total' }] } },
  ]);
  const totalResults = counts[0]?.total ?? 0;
  return {
    reports: entries.map((entry) => reportView(entry)),
    pagination: { page, limit, totalResults, totalPages: Math.ceil(totalResults / limit) },
  };
}

export async function getBloodReport(reportId) {
  const [report] = await AbuseReport.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(reportId) } }, ...joinRequest,
  ]);
  if (!report) throw new RequestError(404, 'Blood request report not found.');
  return reportView(report, true);
}

async function claimDecision(report, actorId, action, reason) {
  if (!reason) throw new RequestError(400, 'Enter a reason for the moderation decision.');
  if (action === 'hide' && !await existsPublicBloodRequest(report.requestId)) {
    throw new RequestError(409, 'Only a public request can be hidden.');
  }
  if (action === 'close' && !await BloodRequest.exists({ _id: report.requestId, status: 'open' })) {
    throw new RequestError(409, 'Only an open request can be closed.');
  }

  const audit = await beginAudit({
    actorId, resourceId: report.requestId, reportId: report._id, reportReason: report.reason, action: actions[action],
  });
  const claimed = await AbuseReport.findOneAndUpdate(
    { _id: report._id, status: 'open', auditId: null }, { $set: { action, auditId: audit._id, decisionReason: reason } },
    { returnDocument: 'after' },
  ).select(reportFields);
  if (claimed) return audit;
  await finishAudit(audit._id, 'conflict');
  throw new RequestError(409, 'This report changed. Reload it before deciding.');
}

export async function decideBloodReport(actorId, reportId, { action, reason }) {
  const report = await AbuseReport.findById(reportId).select(reportFields);
  if (!report) throw new RequestError(404, 'Blood request report not found.');
  if (report.action && report.action !== action) throw new RequestError(409, 'This report already has a different decision.');
  if (report.status !== 'open') {
    if (report.auditId) await finishAudit(report.auditId, 'complete');
    return getBloodReport(reportId);
  }

  // The audit and claimed decision are written before changing visibility. A retry resumes the same decision.
  const audit = report.auditId ? await findAudit(report.auditId).orFail() : await claimDecision(report, actorId, action, reason);
  if (!audit.actorId.equals(actorId)) throw new RequestError(409, 'Another administrator started this decision.');
  if (audit.outcome.status !== 'complete') {
    const applied = audit.outcome.status !== 'conflict' &&
      (action === 'dismiss' || await moderateRequestVisibility(report.requestId, action, audit.actorId, audit._id));
    if (!applied) {
      await finishAudit(audit._id, 'conflict');
      await AbuseReport.updateOne({ _id: reportId, auditId: audit._id }, { $unset: { action: '', auditId: '', decisionReason: '' } });
      throw new RequestError(409, 'The request is no longer available for this action. Reload the report.');
    }
  }

  await AbuseReport.updateOne({ _id: reportId, auditId: audit._id, status: 'open' }, {
    $set: { status: action === 'dismiss' ? 'dismissed' : 'reviewed', reviewedAt: new Date() },
  });
  await finishAudit(audit._id, 'complete');
  return getBloodReport(reportId);
}
