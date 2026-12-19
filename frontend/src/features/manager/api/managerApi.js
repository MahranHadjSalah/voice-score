import { ManagerAPI } from '../../../shared/api/http';

// ── Auth ──────────────────────────────────────────────────────────────────────
export const getManagerMe = () => ManagerAPI.get('/auth/manager/me');

// ── Knowledge Base (RAG) ──────────────────────────────────────────────────────
export const getRagDocuments = () => ManagerAPI.get('/admin/rag/documents');
export const deleteRagDocument = (id) => ManagerAPI.delete(`/admin/rag/documents/${id}`);
export const uploadRagExcel = (fd) =>
  ManagerAPI.post('/admin/rag/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const pasteRagKnowledge = (data) => ManagerAPI.post('/admin/rag/paste', data);
export const addRagManualEntries = (data) => ManagerAPI.post('/admin/rag/manual', data);
export const getRagChunks = (documentId, offset = 0, limit = 50) =>
  ManagerAPI.get('/admin/rag/chunks', { params: { document_id: documentId, offset, limit } });
export const deleteRagChunk = (id) => ManagerAPI.delete(`/admin/rag/chunks/${id}`);
export const getKnowledgeTickets = (status = 'open') =>
  ManagerAPI.get('/admin/rag/tickets', { params: { status } });
export const resolveKnowledgeTicket = (ticketId, data) =>
  ManagerAPI.post(`/admin/rag/tickets/${ticketId}/resolve`, data);

// ── Feedback ──────────────────────────────────────────────────────────────────
export const getFeedbackList = (limit = 100, offset = 0) =>
  ManagerAPI.get('/staff/feedback', { params: { limit, offset } });
export const getFeedbackStats = () => ManagerAPI.get('/staff/feedback/stats');

// ── Staff Voice Analysis ──────────────────────────────────────────────────────
export const staffUploadAudio = (fd) =>
  ManagerAPI.post('/staff/voice/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const getStaffAnalyses = () => ManagerAPI.get('/staff/voice/analyses');
export const getStaffAnalysis = (id) => ManagerAPI.get(`/staff/voice/analyses/${id}`);

// ── Agent Chat ────────────────────────────────────────────────────────────────
export const sendManagerAgentMessage = (message, history = []) =>
  ManagerAPI.post('/manager/agent/chat', { message, history });

// ── Ticket management (manager) ──────────────────────────────────────────────
export const listTickets   = (params) => ManagerAPI.get('/staff/tickets', { params });
export const assignTicket  = (id, engId) => ManagerAPI.post(`/staff/tickets/${id}/assign`, { engineer_id: engId });
export const editTicket    = (id, body)  => ManagerAPI.put(`/staff/tickets/${id}`, body);
export const deleteTicket  = (id)        => ManagerAPI.delete(`/staff/tickets/${id}`);
export const listEngineers = ()          => ManagerAPI.get('/staff/tickets/engineers');
export const listAssignableManagers = () => ManagerAPI.get('/staff/tickets/managers');
export const assignTicketManager = (id, managerId) =>
  ManagerAPI.post(`/staff/tickets/${id}/assign-manager`, { manager_id: managerId });

// ── Marketplace availability (manager) ───────────────────────────────────────
export const getMarketplaceListings = () => ManagerAPI.get('/staff/marketplace/listings');
export const setAvailability = (userId, body) => ManagerAPI.put(`/staff/marketplace/availability/${userId}`, body);

// ── Téléopérateur analytics (manager token — same staff endpoints) ───────────
export const listTeleoperateurs = (params) => ManagerAPI.get('/staff/teleoperateurs', { params });
export const getStaffTeleopProfile = (userId) => ManagerAPI.get(`/staff/teleoperateurs/${userId}`);
export const getStaffTeleopAnalyses = (userId, params) =>
  ManagerAPI.get(`/staff/teleoperateurs/${userId}/analyses`, { params });
export const downloadVoiceFinetuningJsonl = () =>
  ManagerAPI.get('/staff/teleoperateurs/export/finetuning', { responseType: 'blob' });
export const downloadAgentFinetuningJsonl = () =>
  ManagerAPI.get('/staff/teleoperateurs/export/agent-finetuning', { responseType: 'blob' });
