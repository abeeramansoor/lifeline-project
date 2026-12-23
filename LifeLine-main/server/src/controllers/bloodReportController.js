import { decideBloodReport, getBloodReport, listBloodReports, submitBloodReport } from '../services/bloodReportService.js';

export async function reportBloodRequest(request, response) {
  const { params, body } = response.locals.validated;
  await submitBloodReport(request.user.id, params.requestId, body);
  return response.status(201).json({ success: true, data: {}, message: 'Report submitted.' });
}

export async function listReports(_request, response) {
  const data = await listBloodReports(response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function getReport(_request, response) {
  const { reportId } = response.locals.validated.params;
  return response.json({ success: true, data: { report: await getBloodReport(reportId) } });
}

export async function decideReport(request, response) {
  const { params, body } = response.locals.validated;
  const report = await decideBloodReport(request.user.id, params.reportId, body);
  return response.json({ success: true, data: { report } });
}
