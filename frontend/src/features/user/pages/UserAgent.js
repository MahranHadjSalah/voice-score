import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bot, ChevronDown, ChevronUp, Loader, Mic, MicOff, Send, Sparkles, Square, Volume2, X, Ticket } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { publicAgentChat, publicAgentVoiceChat, getAgentTTS, createAgentTicket } from '../../marketplace/api/marketplaceApi';
import OpenAIUsageBadge from '../../../shared/components/OpenAIUsageBadge';

export default function UserAgent() {
  const navigate = useNavigate();
  const [messages, setMessages]           = useState([]);
  const [input, setInput]                 = useState('');
  const [loading, setLoading]             = useState(false);
  const [sessionKey, setSessionKey]       = useState(null);
  const [knowledge, setKnowledge]         = useState('');
  const [showKnowledge, setShowKnowledge] = useState(false);
  const [knowledgeSaved, setKnowledgeSaved] = useState(false);
  
  // Voice Mode States
  const [isVoiceMode, setIsVoiceMode]   = useState(false);
  const [isRecording, setIsRecording]   = useState(false);
  const [timer, setTimer]               = useState(0);
  const [isPlaying, setIsPlaying]       = useState(false);
  
  // Ticket Escalation
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketProblem, setTicketProblem]     = useState('');
  const [ticketDetails, setTicketDetails]     = useState('');
  const [ticketStatus, setTicketStatus]      = useState('idle'); // idle | loading | success | error
  
  const bottomRef = useRef(null);
  const inputRef  = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef   = useRef([]);
  const timerIntervalRef = useRef(null);
  const audioRef         = useRef(new Audio());
  const isVoiceModeRef   = useRef(isVoiceMode);
  const isPlayingRef     = useRef(isPlaying);

  useEffect(() => { isVoiceModeRef.current = isVoiceMode; }, [isVoiceMode]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const userMsg = { role: 'client', content: text, id: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const history = messages.map(m => ({ role: m.role === 'client' ? 'user' : 'assistant', content: m.content }));
      const res = await publicAgentChat(
        text,
        history,
        sessionKey,
        knowledgeSaved ? knowledge : null,
      );

      if (!sessionKey) setSessionKey(res.data.session_key);

      const botMsg = {
        role: 'assistant',
        content: res.data.reply,
        sources: res.data.sources || [],
        openai_usage: res.data.openai_usage || null,
        id: res.data.message_id,
      };
      setMessages(prev => [...prev, botMsg]);

      if (res.data.should_escalate) {
        // Set problem text from current turn
        setTicketProblem(res.data.transcription || (typeof text !== 'undefined' ? text : "Technical Issue"));
        setTimeout(() => setShowTicketModal(true), 1500);
      }
    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        id: Date.now(),
      }]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  // ── Voice Conversation Logic ──────────────────────────────────────────────

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          if (audioBlob.size > 2000 && isVoiceModeRef.current) {
            processVoiceTurn(audioBlob);
          } else if (isVoiceModeRef.current) {
            // If too short, restart cycle if still in voice mode
            setTimeout(() => {
              if (isVoiceModeRef.current && !isPlayingRef.current) startRecording();
            }, 1000);
          }
        }
        stream.getTracks().forEach(t => t.stop());
      };

      recorder.start();
      setIsRecording(true);
      setTimer(7);

      timerIntervalRef.current = setInterval(() => {
        setTimer(prev => {
          if (prev <= 1) {
            stopRecording();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

    } catch (err) {
      console.error('Mic error:', err);
      setIsVoiceMode(false);
    }
  };

  const processVoiceTurn = async (blob) => {
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', blob, 'turn.webm');
      if (sessionKey) fd.append('session_key', sessionKey);
      if (knowledgeSaved) fd.append('extra_knowledge', knowledge);

      const res = await publicAgentVoiceChat(fd);
      if (!sessionKey) setSessionKey(res.data.session_key);

      // Add messages
      if (res.data.transcription) {
        setMessages(prev => [...prev, { role: 'client', content: res.data.transcription, id: Date.now() }]);
      }
      
      const botMsg = {
        role: 'assistant',
        content: res.data.reply,
        sources: res.data.sources || [],
        openai_usage: res.data.openai_usage || null,
        id: res.data.message_id,
      };
      setMessages(prev => [...prev, botMsg]);

      if (res.data.should_escalate) {
        setTicketProblem(res.data.transcription || "Technical Issue (Voice Chat)");
        setTimeout(() => setShowTicketModal(true), 2500);
      }

      // TTS and Play
      const ttsRes = await getAgentTTS(res.data.reply);
      const url = URL.createObjectURL(ttsRes.data);
      
      setIsPlaying(true);
      audioRef.current.src = url;
      audioRef.current.play();
      
      audioRef.current.onended = () => {
        setIsPlaying(false);
        URL.revokeObjectURL(url);
        // Start next turn after a small delay
        if (isVoiceModeRef.current) {
          setTimeout(() => isVoiceModeRef.current && startRecording(), 800);
        }
      };

    } catch (err) {
      console.error('Voice turn error:', err);
      setLoading(false);
      if (isVoiceMode) setIsVoiceMode(false);
    } finally {
      setLoading(false);
    }
  };

  const handleEscalate = async (e) => {
    e?.preventDefault();
    if (!ticketProblem.trim() || ticketStatus === 'loading') return;

    setTicketStatus('loading');
    try {
      // Build conversation history for the ticket
      const history = messages.map(m => ({
        role: m.role === 'client' ? 'user' : 'assistant',
        content: m.content
      }));

      const latestAssistant = [...messages].reverse().find(m => m.role === 'assistant');

      await createAgentTicket({
        title: ticketProblem.slice(0, 100),
        problem: ticketProblem,
        details: ticketDetails.trim() || null,
        history,
        last_agent_reply: latestAssistant?.content || null,
        last_sources: latestAssistant?.sources || []
      });

      setTicketStatus('success');
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `✅ **Ticket Created!** I have escalated your issue regarding "${ticketProblem}" to our management team. They will review it and get back to you soon.`,
        id: Date.now()
      }]);

      setTimeout(() => {
        setShowTicketModal(false);
        setTicketStatus('idle');
        setTicketProblem('');
        setTicketDetails('');
      }, 2000);

    } catch (err) {
      console.error('Escalation error:', err);
      setTicketStatus('error');
    }
  };

  useEffect(() => {
    if (isVoiceMode) {
      startRecording();
    } else {
      stopRecording();
      audioRef.current.pause();
      setIsPlaying(false);
    }
    return () => {
      stopRecording();
      audioRef.current.pause();
    };
  }, [isVoiceMode]);

  return (
    <div className="agent-page">
      <div className="agent-chat-container">
        {/* Header */}
        <div className="agent-header">
          <div className="agent-header-main">
            <div className="agent-avatar-lg">
              <Bot size={20} />
            </div>
            <div>
              <div className="agent-header-name">AI Support Agent</div>
              <div className="agent-header-status">
                <span className="agent-online-dot" />
                Always online · Powered by VoiceScore
              </div>
            </div>
          </div>
          <div className="agent-header-actions">
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const lastUserMsg = [...messages].reverse().find(m => m.role === 'client');
                if (lastUserMsg) setTicketProblem(lastUserMsg.content);
                setShowTicketModal(true);
              }}
              title="Escalate to Manager"
            >
              <Ticket size={15} />
              Escalate
            </button>
            <button
              className={`btn ${isVoiceMode ? 'btn-danger' : 'btn-primary'} btn-sm`}
              onClick={() => setIsVoiceMode(v => !v)}
              title={isVoiceMode ? 'Exit Voice Mode' : 'Start Voice Conversation'}
            >
              {isVoiceMode ? <MicOff size={15} /> : <Mic size={15} />}
              {isVoiceMode ? 'Stop Voice' : 'Voice Mode'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowKnowledge(s => !s)}
              title="Paste knowledge context"
            >
              <Sparkles size={15} />
              {showKnowledge ? 'Hide' : 'Add context'}
            </button>
          </div>
        </div>

        {/* Knowledge panel */}
        {showKnowledge && (
          <div className="agent-knowledge-panel">
            <div className="agent-knowledge-header">
              <span className="agent-knowledge-title">Custom Knowledge Context</span>
              <button className="btn-icon" onClick={() => setShowKnowledge(false)}><X size={16} /></button>
            </div>
            <p className="agent-knowledge-desc">
              Paste your product docs, FAQs, or any text. The agent will use this to answer your questions.
            </p>
            <textarea
              className="agent-input"
              rows={6}
              value={knowledge}
              onChange={e => setKnowledge(e.target.value)}
              placeholder="Paste your knowledge base here… e.g. product documentation, pricing, FAQ…"
              style={{ resize: 'vertical', minHeight: 120 }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => { setKnowledgeSaved(true); setShowKnowledge(false); }}
                disabled={!knowledge.trim()}
              >
                Save & Use this context
              </button>
              {knowledgeSaved && (
                <button className="btn btn-ghost btn-sm"
                  onClick={() => { setKnowledgeSaved(false); setKnowledge(''); }}>
                  Clear context
                </button>
              )}
            </div>
          </div>
        )}

        {knowledgeSaved && (
          <div className="agent-context-banner">
            <Sparkles size={12} /> Custom knowledge context active — {knowledge.length} characters loaded
            <button className="agent-context-remove"
              onClick={() => { setKnowledgeSaved(false); setKnowledge(''); }}>Remove</button>
          </div>
        )}

        {/* Messages */}
        <div className="agent-messages">
          {messages.length === 0 && (
            <div className="agent-empty-state">
              <div className="agent-empty-icon">
                <Bot size={32} />
              </div>
              <strong>AI Support Agent</strong>
              <p>
                Ask me anything about our services. You can also paste your own documentation above
                so I can answer product-specific questions.
              </p>
              <div className="agent-suggestions">
                {[
                  'What services do you offer?',
                  'How do I get started?',
                  'What are the pricing options?',
                  'Can I speak to a human agent?',
                ].map(s => (
                  <button key={s} className="agent-suggestion-chip"
                    onClick={() => { setInput(s); setTimeout(() => inputRef.current?.focus(), 50); }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={msg.id || i} className={`agent-msg-row ${msg.role === 'client' ? 'agent-msg-user' : 'agent-msg-bot'}`}>
              <div className="agent-msg-avatar">
                {msg.role === 'assistant' ? <Bot size={14} /> : msg.role === 'client' ? 'U' : null}
              </div>
              <div className="agent-msg-body">
                <div className="agent-msg-bubble">
                  {msg.role === 'assistant' ? (
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  ) : (
                    msg.content
                  )}
                </div>
                {msg.role === 'assistant' && <OpenAIUsageBadge usage={msg.openai_usage} />}
              </div>
            </div>
          ))}

          {loading && !isRecording && (
            <div className="agent-msg-row agent-msg-bot">
              <div className="agent-msg-avatar"><Bot size={14} /></div>
              <div className="agent-msg-body">
                <div className="agent-msg-bubble agent-typing">
                  <span /><span /><span />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Voice Mode Status */}
        {isVoiceMode && (
          <div className="agent-voice-status">
            {isRecording ? (
              <>
                <div className="agent-voice-pulse">
                  <Mic size={20} />
                </div>
                <div className="agent-voice-info">
                  <span className="agent-voice-label recording">Recording...</span>
                  <span className="agent-voice-sub">Speaking turn: {timer}s remaining</span>
                </div>
                <button className="btn btn-ghost btn-sm btn-icon" onClick={stopRecording}>
                  <Square size={16} />
                </button>
              </>
            ) : isPlaying ? (
              <>
                <Volume2 size={20} style={{ color: 'var(--accent)' }} />
                <div className="agent-voice-info">
                  <span className="agent-voice-label">AI is speaking...</span>
                  <span className="agent-voice-sub">Listen to the reply</span>
                </div>
                <Loader size={16} className="spin-anim" style={{ color: 'var(--accent)' }} />
              </>
            ) : loading ? (
              <>
                <Loader size={20} className="spin-anim" style={{ color: 'var(--accent)' }} />
                <div className="agent-voice-info">
                  <span className="agent-voice-label">Processing...</span>
                  <span className="agent-voice-sub">AI is thinking and generating audio</span>
                </div>
              </>
            ) : (
              <span className="agent-voice-sub">Preparing next turn...</span>
            )}
          </div>
        )}

        {/* Input */}
        <div className="agent-input-stack">
          <form className="agent-input-bar" onSubmit={send}>
            <input
              ref={inputRef}
              className="agent-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask anything…"
              disabled={loading}
              autoFocus
            />
            <button className="btn btn-primary agent-send-btn" type="submit" disabled={!input.trim() || loading}>
              {loading ? <Loader size={16} className="spin-anim" /> : <Send size={16} />}
            </button>
          </form>
        </div>
      </div>

      {/* Ticket Modal */}
      {showTicketModal && (
        <div className="modal-overlay">
          <div className="modal-content card" style={{ maxWidth: 500, width: '100%', position: 'relative' }}>
            <button className="btn-icon" style={{ position: 'absolute', top: 16, right: 16 }} onClick={() => setShowTicketModal(false)}>
              <X size={20} />
            </button>
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <div className="agent-ticket-icon">
                  <Ticket size={24} />
                </div>
                <div>
                  <h3 style={{ margin: 0 }}>Escalate to Manager</h3>
                  <p style={{ margin: '4px 0 0', color: 'var(--text-2)', fontSize: 13 }}>AI couldn't solve it? Create a ticket for our team.</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleEscalate}>
              <div className="form-group">
                <label className="form-label">Problem (Brief)</label>
                <input
                  className="form-input"
                  placeholder="e.g. WiFi is not working"
                  value={ticketProblem}
                  onChange={e => setTicketProblem(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Additional Details (Optional)</label>
                <textarea
                  className="form-input"
                  rows={4}
                  placeholder="Describe what you tried or any specific error messages..."
                  value={ticketDetails}
                  onChange={e => setTicketDetails(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowTicketModal(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`btn ${ticketStatus === 'success' ? 'btn-success' : 'btn-primary'}`}
                  style={{ flex: 2 }}
                  disabled={ticketStatus === 'loading' || ticketStatus === 'success' || !ticketProblem.trim()}
                >
                  {ticketStatus === 'loading' ? <Loader size={18} className="spin-anim" /> :
                   ticketStatus === 'success' ? 'Ticket Created!' :
                   'Create Ticket'}
                </button>
              </div>
              {ticketStatus === 'error' && (
                <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 12, textAlign: 'center' }}>
                  Failed to create ticket. Please try again.
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

