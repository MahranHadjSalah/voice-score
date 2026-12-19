import { UserAPI } from '../../../shared/api/http';

export const userLogin = (email, password) =>
  UserAPI.post('/auth/user/login', { email, password });

/** Voice + coaching + agent workspace (User.role === teleoperateur). */
export const teleoperateurLogin = (email, password) =>
  UserAPI.post('/auth/teleoperateur/login', { email, password });

export const getMe = () => UserAPI.get('/user/me');
export const getMyAnalyses = () => UserAPI.get('/user/analyses');
/** Analyses + Voice Mixer desktop session summary (téléop dashboard). */
export const getDashboardSummary = () => UserAPI.get('/user/dashboard-summary');
export const getMyProfiles = () => UserAPI.get('/user/profiles');
export const createMyProfile = (data) => UserAPI.post('/user/profiles', data);
export const uploadMyImage = (fd) =>
  UserAPI.post('/user/me/image', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const uploadAudio = (fd) =>
  UserAPI.post('/user/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const getCoachingOverview = () => UserAPI.get('/user/coaching/overview');
export const getLiveCoachingBootstrap = () => UserAPI.get('/user/coaching/live/bootstrap');
export const startCoachingExercise = (exerciseId) =>
  UserAPI.post(`/user/coaching/exercises/${exerciseId}/start`);
export const completeCoachingExercise = (exerciseId, data = {}) =>
  UserAPI.post(`/user/coaching/exercises/${exerciseId}/complete`, data);
export const requestLiveCoachingTurn = (fd) =>
  UserAPI.post('/user/coaching/live/respond', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const requestLiveCoachingTts = (text) =>
  UserAPI.post('/user/coaching/live/tts', { text }, { responseType: 'blob' });

// ── Ticket management (téléopérateur/engineer) ───────────────────────────────
export const listMyTickets  = (params)   => UserAPI.get('/user/tickets', { params });
export const startTicket    = (id)       => UserAPI.put(`/user/tickets/${id}/start`);
export const solveTicket    = (id, body) => UserAPI.put(`/user/tickets/${id}/solve`, body);
export const escalateTicket = (id, body) => UserAPI.put(`/user/tickets/${id}/escalate`, body);

// ── AI Agent Chat ─────────────────────────────────────────────────────────────
export const sendAgentMessage = (message, history = []) =>
  UserAPI.post('/user/agent/chat', { message, history });
export const sendAgentVoiceTurn = (fd) =>
  UserAPI.post('/user/agent/voice-turn', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const requestAgentTts = (text) =>
  UserAPI.post('/user/agent/tts', { text }, { responseType: 'blob' });
export const getAgentHistory = () => UserAPI.get('/user/agent/history');
export const createAgentTicket = (data) => UserAPI.post('/user/agent/tickets', data);
export const submitFeedback = (data) => UserAPI.post('/user/agent/feedback', data);

// -- Direct Messages -------------------------------------------------------------
export const listMyDMs = () => UserAPI.get('/user/messages');
export const getMyDMThread = (clientId) => UserAPI.get(`/user/messages/${clientId}`);
export const replyToDM = (clientId, content) => UserAPI.post(`/user/messages/${clientId}`, { content });
