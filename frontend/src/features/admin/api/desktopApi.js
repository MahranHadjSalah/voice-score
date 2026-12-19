import { AdminAPI } from '../../../shared/api/http';

export const getDesktopSessions = (limit = 50) => AdminAPI.get(`/desktop/sessions?limit=${limit}`);
export const getActiveDesktopMachines = () => AdminAPI.get('/desktop/active-machines');
export const pingDesktopBackend = () => AdminAPI.get('/desktop/ping');
export const getLiveAgents = () => AdminAPI.get('/desktop/live-agents');
export const getDesktopFraudRules = () => AdminAPI.get('/desktop/fraud-rules');
export const createDesktopFraudRule = (data) => AdminAPI.post('/desktop/fraud-rules', data);
export const updateDesktopFraudRule = (ruleId, data) =>
  AdminAPI.patch(`/desktop/fraud-rules/${encodeURIComponent(ruleId)}`, data);
export const deleteDesktopFraudRule = (ruleId) =>
  AdminAPI.delete(`/desktop/fraud-rules/${encodeURIComponent(ruleId)}`);
export const scanDesktopFraud = () => AdminAPI.post('/desktop/fraud/scan');
export const getDesktopTranscript = (sessionId) =>
  AdminAPI.get(`/desktop/sessions/${encodeURIComponent(sessionId)}/transcript`);
export const downloadDesktopTranscript = (sessionId) =>
  AdminAPI.get(`/desktop/sessions/${encodeURIComponent(sessionId)}/transcript.txt`, {
    responseType: 'blob',
  });
