import { AdminAPI, ManagerAPI } from '../../../shared/api/http';

export const adminLogin = (email, password) =>
  AdminAPI.post('/auth/admin/login', { email, password });

export const managerLogin = (email, password) =>
  ManagerAPI.post('/auth/manager/login', { email, password });

export const getUsers = () => AdminAPI.get('/admin/users');
export const getUser = (id) => AdminAPI.get(`/admin/users/${id}`);
export const createUser = (data) => AdminAPI.post('/admin/users', data);
export const updateUser = (id, data) => AdminAPI.put(`/admin/users/${id}`, data);
export const deleteUser = (id) => AdminAPI.delete(`/admin/users/${id}`);
export const getUserAnalyses = (id) => AdminAPI.get(`/admin/users/${id}/analyses`);
export const uploadUserImage = (id, fd) =>
  AdminAPI.post(`/admin/users/${id}/image`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const getAdminHistory = () => AdminAPI.get('/admin/history');
export const getAdminDashboard = () => AdminAPI.get('/admin/dashboard');
export const getPublicUserAgentPrompt = () => AdminAPI.get('/admin/agent-prompts/public-user');
export const updatePublicUserAgentPrompt = (prompt) =>
  AdminAPI.put('/admin/agent-prompts/public-user', { prompt });

export const getAdmins = () => AdminAPI.get('/admin/admins');
export const createAdmin = (data) => AdminAPI.post('/admin/admins', data);
export const deleteAdmin = (id) => AdminAPI.delete(`/admin/admins/${id}`);

export const getManagers = () => AdminAPI.get('/admin/managers');
export const createManager = (data) => AdminAPI.post('/admin/managers', data);
export const deleteManager = (id) => AdminAPI.delete(`/admin/managers/${id}`);
export const uploadAdminImage = (id, fd) =>
  AdminAPI.post(`/admin/admins/${id}/image`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// ── Staff Voice Analysis ──────────────────────────────────────────────────────
export const staffUploadAudio = (fd) =>
  AdminAPI.post('/staff/voice/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const getStaffAnalyses = () => AdminAPI.get('/staff/voice/analyses');
export const getStaffAnalysis = (id) => AdminAPI.get(`/staff/voice/analyses/${id}`);

// ── RAG Knowledge Base ────────────────────────────────────────────────────────
export const getRagDocuments = () => AdminAPI.get('/admin/rag/documents');
export const deleteRagDocument = (id) => AdminAPI.delete(`/admin/rag/documents/${id}`);
export const uploadRagExcel = (fd) =>
  AdminAPI.post('/admin/rag/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
export const pasteRagKnowledge = (data) => AdminAPI.post('/admin/rag/paste', data);
export const addRagManualEntries = (data) => AdminAPI.post('/admin/rag/manual', data);
export const getRagChunks = (documentId, offset = 0, limit = 50) =>
  AdminAPI.get('/admin/rag/chunks', { params: { document_id: documentId, offset, limit } });
export const deleteRagChunk = (id) => AdminAPI.delete(`/admin/rag/chunks/${id}`);

// ── Ticket management (admin) ─────────────────────────────────────────────────
export const listTickets   = (params) => AdminAPI.get('/staff/tickets', { params });
export const assignTicket  = (id, engId) => AdminAPI.post(`/staff/tickets/${id}/assign`, { engineer_id: engId });
export const editTicket    = (id, body)  => AdminAPI.put(`/staff/tickets/${id}`, body);
export const deleteTicket  = (id)        => AdminAPI.delete(`/staff/tickets/${id}`);
export const listEngineers = ()          => AdminAPI.get('/staff/tickets/engineers');
export const listAssignableManagers = () => AdminAPI.get('/staff/tickets/managers');
export const assignTicketManager = (id, managerId) =>
  AdminAPI.post(`/staff/tickets/${id}/assign-manager`, { manager_id: managerId });

// ── Marketplace listings (admin) ──────────────────────────────────────────────
export const getMarketplaceListings = () => AdminAPI.get('/staff/marketplace/listings');
export const setMarketplaceAvailability = (userId, body) => AdminAPI.put(`/staff/marketplace/availability/${userId}`, body);
export const deleteMarketplaceListing = (userId) => AdminAPI.delete(`/staff/marketplace/availability/${userId}`);

// ── Téléopérateur analytics (admin token — staff endpoints) ───────────────────
export const listTeleoperateurs = (params) => AdminAPI.get('/staff/teleoperateurs', { params });
export const getStaffTeleopProfile = (userId) => AdminAPI.get(`/staff/teleoperateurs/${userId}`);
export const getStaffTeleopAnalyses = (userId, params) =>
  AdminAPI.get(`/staff/teleoperateurs/${userId}/analyses`, { params });
export const downloadVoiceFinetuningJsonl = () =>
  AdminAPI.get('/staff/teleoperateurs/export/finetuning', { responseType: 'blob' });
export const downloadAgentFinetuningJsonl = () =>
  AdminAPI.get('/staff/teleoperateurs/export/agent-finetuning', { responseType: 'blob' });
