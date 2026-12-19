import api from './http.js';

// Auth
export const vmLogin = (email, password) =>
  api.post('/auth/teleoperateur/login', { email, password });

// Desktop session management
export const vmSessionStart = (sessionId, machineId, machineName) =>
  api.post('/desktop/session/start', {
    session_id: sessionId,
    machine_id: machineId,
    machine_name: machineName,
    started_at: new Date().toISOString(),
    app_version: '1.0.0',
  });

export const vmSessionAuth = (sessionId, machineId) =>
  api.post('/desktop/session/auth', { session_id: sessionId, machine_id: machineId });

export const vmHeartbeat = (machineId, machineName, version) =>
  api.post('/desktop/heartbeat', {
    machine_id: machineId,
    machine_name: machineName,
    app_version: version,
    is_running: true,
  });

export const vmStatusUpdate = (sessionId, status) =>
  api.post('/desktop/status', { session_id: sessionId, status });

export const vmTranscriptChunk = (sessionId, text, idx, speaker) =>
  api.post('/desktop/call/transcript-chunk', { session_id: sessionId, text, idx, speaker });

export const vmCallEnd = (sessionId) =>
  api.post('/desktop/call/end', { session_id: sessionId });

// User / analysis endpoints (reused from web app)
export const getMyProfile = () =>
  api.get('/user/me');

export const getMyAnalyses = () =>
  api.get('/user/analyses');

export const uploadAudio = (fd) =>
  api.post('/user/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const getCoachingOverview = () =>
  api.get('/user/coaching/overview');

export const startCoachingExercise = (id) =>
  api.post(`/user/coaching/exercises/${id}/start`);

export const completeCoachingExercise = (id, data) =>
  api.post(`/user/coaching/exercises/${id}/complete`, data);
