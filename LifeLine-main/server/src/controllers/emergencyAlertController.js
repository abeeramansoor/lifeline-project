import {
  listEmergencyAlerts, previewEmergencyAlert, retryEmergencyAlert, sendEmergencyAlert,
} from '../services/emergencyAlertService.js';

export async function previewAlert(_request, response) {
  const data = await previewEmergencyAlert(response.locals.validated.query);
  return response.json({ success: true, data });
}

export async function sendAlert(request, response) {
  const data = await sendEmergencyAlert(request.user.id, response.locals.validated.body);
  return response.status(data.reused ? 200 : 201).json({ success: true, data });
}

export async function retryAlert(request, response) {
  const { alertId } = response.locals.validated.params;
  const data = await retryEmergencyAlert(request.user.id, alertId);
  return response.json({ success: true, data });
}

export async function getAlertHistory(request, response) {
  const data = await listEmergencyAlerts(request.user.id, response.locals.validated.query);
  return response.json({ success: true, data });
}
