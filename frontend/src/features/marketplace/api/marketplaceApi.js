import axios from 'axios';
import { PublicAPI } from '../../../shared/api/http';

const BASE = 'http://localhost:8000/api';

// ── Public browsing ───────────────────────────────────────────────────────────
export const getPublicTeleoperateurs = (availableOnly = true) =>
  PublicAPI.get('/teleoperateurs', { params: { available_only: availableOnly } });

export const getPublicTeleoperateur = (id) =>
  PublicAPI.get(`/teleoperateurs/${id}`);

// ── Client auth ───────────────────────────────────────────────────────────────
export const clientRegister = (data) =>
  PublicAPI.post('/auth/register', data);

export const clientLogin = (email, password) =>
  PublicAPI.post('/auth/login', { email, password });

// ── AI Agent chat ─────────────────────────────────────────────────────────────
export const publicAgentChat = (message, history = [], sessionKey = null, extraKnowledge = null) =>
  PublicAPI.post('/agent/chat', { message, history, session_key: sessionKey, extra_knowledge: extraKnowledge });

export const publicAgentVoiceChat = (formData) =>
  PublicAPI.post('/agent/voice-chat', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });

export const getAgentTTS = (text) =>
  PublicAPI.post('/agent/tts', { text }, { responseType: 'blob' });

export const getAgentSession = (sessionKey) =>
  PublicAPI.get(`/agent/sessions/${sessionKey}`);

export const createAgentTicket = (data) =>
  PublicAPI.post('/agent/tickets', data);

// ── Direct messages ───────────────────────────────────────────────────────────
export const sendDM = (teleopId, content) =>
  PublicAPI.post(`/messages/${teleopId}`, { content });

export const getDMThread = (teleopId) =>
  PublicAPI.get(`/messages/${teleopId}`);

export const getAllDMThreads = () =>
  PublicAPI.get('/messages');
