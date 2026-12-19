import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronUp,
  Loader,
  Send,
  Sparkles,
  X,
  Mic,
  MicOff,
  Volume2,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { publicAgentChat } from '../api/marketplaceApi';
import { useAuth } from '../../../shared/auth/AuthContext';
import OpenAIUsageBadge from '../../../shared/components/OpenAIUsageBadge';

const LIVE_TALK_SECONDS = 12;
const LIVE_TALK_SILENCE_MS = 1800;
const BROWSER_TTS_START_TIMEOUT_MS = 700;

export default function MarketplaceAgent({ normalUser = false }) {
  const navigate = useNavigate();
  const { clientUser } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionKey, setSessionKey] = useState(null);
  const [knowledge, setKnowledge] = useState('');
  const [showKnowledge, setShowKnowledge] = useState(false);
  const [knowledgeSaved, setKnowledgeSaved] = useState(false);
  const [listening, setListening] = useState(false);
  const [conversationActive, setConversationActive] = useState(false);
  const [spokenRepliesEnabled, setSpokenRepliesEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const activeStreamRef = useRef(null);
  const turnTimeoutRef = useRef(null);
  const turnCancelledRef = useRef(false);
  const audioUrlRef = useRef(null);
  const audioElementRef = useRef(null);
  const conversationActiveRef = useRef(false);
  const speechRecognitionRef = useRef(null);
  const speechSilenceTimeoutRef = useRef(null);
  const speechTranscriptRef = useRef('');
  const sessionKeyRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, listening]);

  useEffect(() => {
    conversationActiveRef.current = conversationActive;
  }, [conversationActive]);

  useEffect(() => {
    sessionKeyRef.current = sessionKey;
  }, [sessionKey]);

  const clearListeningResources = () => {
    if (turnTimeoutRef.current) {
      clearTimeout(turnTimeoutRef.current);
      turnTimeoutRef.current = null;
    }
    if (speechSilenceTimeoutRef.current) {
      clearTimeout(speechSilenceTimeoutRef.current);
      speechSilenceTimeoutRef.current = null;
    }
    if (speechRecognitionRef.current) {
      const recognition = speechRecognitionRef.current;
      speechRecognitionRef.current = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        // Already stopped.
      }
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      turnCancelledRef.current = true;
      clearListeningResources();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const buildConversationHistory = () =>
    messages
      .filter((msg) => msg.role === 'client' || msg.role === 'assistant')
      .map((msg) => ({ role: msg.role === 'client' ? 'user' : 'assistant', content: msg.content }));

  const updateSessionKey = (nextSessionKey) => {
    if (!nextSessionKey || sessionKeyRef.current) return;
    sessionKeyRef.current = nextSessionKey;
    setSessionKey(nextSessionKey);
  };

  const appendAssistantMessage = (data) => {
    updateSessionKey(data.session_key);
    const botMsg = {
      role: 'assistant',
      content: data.reply,
      sources: data.sources || [],
      openai_usage: data.openai_usage || null,
      id: data.message_id || Date.now(),
    };
    setMessages((prev) => [...prev, botMsg]);
    return botMsg;
  };

  const speakWithBrowser = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.reject(new Error('Browser speech synthesis is unavailable.'));
    }
    window.speechSynthesis.cancel();

    return new Promise((resolve, reject) => {
      let started = false;
      let done = false;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const preferredVoice =
        voices.find((voice) => voice.lang?.toLowerCase().startsWith('en') && voice.localService) ||
        voices.find((voice) => voice.lang?.toLowerCase().startsWith('en')) ||
        voices[0];

      const startTimer = window.setTimeout(() => {
        if (!started && !done) {
          done = true;
          window.speechSynthesis.cancel();
          reject(new Error('Browser speech synthesis did not start quickly.'));
        }
      }, BROWSER_TTS_START_TIMEOUT_MS);

      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(startTimer);
        resolve();
      };

      const utterance = new SpeechSynthesisUtterance(text);
      if (preferredVoice) {
        utterance.voice = preferredVoice;
        utterance.lang = preferredVoice.lang || 'en-US';
      } else {
        utterance.lang = 'en-US';
      }
      utterance.rate = 1.08;
      utterance.pitch = 1;
      utterance.onstart = () => {
        started = true;
        window.clearTimeout(startTimer);
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
      window.setTimeout(() => window.speechSynthesis.resume?.(), 0);
      window.setTimeout(() => window.speechSynthesis.resume?.(), 250);
    });
  };

  async function playAssistantReply(text) {
    if (!spokenRepliesEnabled || !text) return;

    try {
      setIsSpeaking(true);
      setStatusNote('Speaking reply...');
      await speakWithBrowser(text);
      setStatusNote('Assistant finished speaking.');
      return;
    } catch {
      setStatusNote('Text reply is ready. Browser voice is unavailable or blocked.');
    } finally {
      setIsSpeaking(false);
    }
  }

  const send = async (event) => {
    event?.preventDefault();
    const text = input.trim();
    if (!text || loading || listening) return;

    setMessages((prev) => [...prev, { role: 'client', content: text, id: Date.now() }]);
    setInput('');
    setLoading(true);
    setError('');
    setStatusNote('');

    try {
      const response = await publicAgentChat(
        text,
        buildConversationHistory(),
        sessionKeyRef.current,
        knowledgeSaved ? knowledge : null,
      );
      appendAssistantMessage(response.data);
      await playAssistantReply(response.data.reply);
    } catch {
      setError('Sorry, I encountered an error. Please try again.');
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        id: Date.now(),
      }]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const submitVoiceTranscript = async (text) => {
    const transcript = (text || '').trim();
    if (!transcript) {
      setStatusNote('No speech detected. Listening again...');
      if (conversationActiveRef.current) startListeningTurn();
      return;
    }

    setMessages((prev) => [...prev, { role: 'client', content: transcript, id: Date.now() }]);
    setLoading(true);
    setError('');
    setStatusNote('Sending your words...');

    try {
      const response = await publicAgentChat(
        transcript,
        buildConversationHistory(),
        sessionKeyRef.current,
        knowledgeSaved ? knowledge : null,
      );
      appendAssistantMessage(response.data);
      setStatusNote('Reply ready.');
      await playAssistantReply(response.data.reply);
    } catch {
      setError("I'm sorry, I couldn't process your voice turn. Please try again.");
    } finally {
      setLoading(false);
      if (conversationActiveRef.current) {
        setStatusNote('Listening for your next turn...');
        startListeningTurn();
      }
    }
  };

  const startBrowserSpeechTurn = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return false;

    const recognition = new SpeechRecognition();
    speechRecognitionRef.current = recognition;
    speechTranscriptRef.current = '';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    const stopAfterSilence = () => {
      if (speechSilenceTimeoutRef.current) {
        clearTimeout(speechSilenceTimeoutRef.current);
      }
      speechSilenceTimeoutRef.current = setTimeout(() => {
        if (speechRecognitionRef.current === recognition) {
          setStatusNote('Got it. Preparing the answer...');
          try {
            recognition.stop();
          } catch {
            clearListeningResources();
            setListening(false);
            submitVoiceTranscript(speechTranscriptRef.current);
          }
        }
      }, LIVE_TALK_SILENCE_MS);
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalText += piece;
        } else {
          interim += piece;
        }
      }
      speechTranscriptRef.current = `${finalText || ''} ${interim || ''}`.trim();
      if (speechTranscriptRef.current) {
        setStatusNote(`Listening: "${speechTranscriptRef.current}"`);
        stopAfterSilence();
      }
    };

    recognition.onerror = () => {
      clearListeningResources();
      setListening(false);
      setError('Browser speech recognition failed. Please check microphone permission and use Chrome or Edge for fastest voice chat.');
      setStatusNote('');
    };

    recognition.onend = () => {
      const transcript = speechTranscriptRef.current.trim();
      clearListeningResources();
      setListening(false);
      if (turnCancelledRef.current || !conversationActiveRef.current) {
        setStatusNote('Conversation ended.');
        return;
      }
      submitVoiceTranscript(transcript);
    };

    try {
      recognition.start();
      setListening(true);
      setStatusNote('Listening... pause for about 2 seconds when you are finished.');
      turnTimeoutRef.current = setTimeout(() => {
        if (speechRecognitionRef.current === recognition) {
          setStatusNote('Got it. Preparing the answer...');
          recognition.stop();
        }
      }, LIVE_TALK_SECONDS * 1000);
      return true;
    } catch {
      clearListeningResources();
      setListening(false);
      return false;
    }
  };

  const startListeningTurn = async () => {
    if (loading || listening || !conversationActiveRef.current) return;
    turnCancelledRef.current = false;
    setError('');

    if (typeof window !== 'undefined' && startBrowserSpeechTurn()) {
      return;
    }
    setError('Fast voice conversation needs browser speech recognition. Please use Chrome or Edge and allow microphone access.');
    setStatusNote('');
  };

  const startConversation = async () => {
    if (conversationActiveRef.current) return;
    conversationActiveRef.current = true;
    setConversationActive(true);
    setStatusNote('Conversation started. The assistant is listening for your first turn...');
    await startListeningTurn();
  };

  const endConversation = () => {
    conversationActiveRef.current = false;
    setConversationActive(false);
    turnCancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      clearListeningResources();
      setListening(false);
    }
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.currentTime = 0;
      audioElementRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setStatusNote('Conversation ended.');
  };

  const replayLastAssistant = async () => {
    const latestAssistant = [...messages].reverse().find((msg) => msg.role === 'assistant');
    if (!latestAssistant) {
      setStatusNote('No assistant reply is available to replay yet.');
      return;
    }
    await playAssistantReply(latestAssistant.content);
  };

  return (
    <div className={`marketplace-agent-page ${conversationActive ? 'voice-active' : ''}`}>
      <header className="marketplace-agent-header">
        <button className="btn-icon" onClick={() => navigate(normalUser ? '/login' : '/marketplace')} title={normalUser ? 'Back to access' : 'Back to marketplace'}>
          <ArrowLeft size={18} />
        </button>
        <div className="agent-identity">
          <div className={`agent-avatar-wrap ${isSpeaking ? 'speaking-anim' : ''}`}>
            <Bot size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>AI Support Agent</div>
            <div className="text-muted small">Always online - voice conversation ready</div>
          </div>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            className={`btn btn-sm ${conversationActive ? 'btn-danger' : 'btn-primary'}`}
            onClick={conversationActive ? endConversation : startConversation}
            disabled={loading && !conversationActive}
          >
            {conversationActive ? <MicOff size={15} /> : <Mic size={15} />}
            {conversationActive ? 'End Conversation' : 'Voice Conversation'}
          </button>

          <label className="agent-voice-toggle" style={{ alignSelf: 'center' }}>
            <input
              type="checkbox"
              checked={spokenRepliesEnabled}
              onChange={(event) => setSpokenRepliesEnabled(event.target.checked)}
            />
            <span>
              <Volume2 size={14} />
              Spoken replies
            </span>
          </label>

          <button className="btn btn-ghost btn-sm" onClick={replayLastAssistant}>
            <Volume2 size={15} />
            Replay
          </button>

          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setShowKnowledge((value) => !value)}
            title="Paste knowledge context"
          >
            <Sparkles size={15} />
            {showKnowledge ? 'Hide' : 'Add context'}
          </button>
        </div>
      </header>

      {!clientUser && !normalUser && (
        <div
          style={{
            padding: '10px 16px',
            borderBottom: '1px solid var(--border-1)',
            background: 'var(--bg-2)',
            fontSize: 13,
            textAlign: 'center',
          }}
        >
          <span className="text-muted">Evaluating operators for your team? </span>
          <Link to="/login" style={{ fontWeight: 600 }}>Business sign in</Link>
          <span className="text-muted"> - </span>
          <Link to="/register">Register</Link>
          <span className="text-muted"> - </span>
          <Link to="/marketplace">Operator marketplace</Link>
        </div>
      )}

      {conversationActive && (
        <div className="voice-status-bar">
          {listening ? (
            <div className="status-recording">
              <span className="dot pulse" />
              Listening...
            </div>
          ) : isSpeaking ? (
            <div className="status-speaking">
              <Volume2 size={16} className="volume-anim" />
              AI is speaking...
            </div>
          ) : loading ? (
            <div className="status-processing">
              <Loader size={16} className="spin-anim" />
              Processing...
            </div>
          ) : (
            <div className="status-idle">Conversation open</div>
          )}
        </div>
      )}

      {showKnowledge && (
        <div className="marketplace-knowledge-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>Custom Knowledge Context</span>
            <button className="btn-icon" onClick={() => setShowKnowledge(false)}><X size={16} /></button>
          </div>
          <p className="text-muted small" style={{ marginBottom: 8 }}>
            Paste product docs, FAQs, prices, or any text. The agent will use this context in answers.
          </p>
          <textarea
            className="form-input"
            rows={6}
            value={knowledge}
            onChange={(event) => setKnowledge(event.target.value)}
            placeholder="Paste your knowledge base here..."
            style={{ resize: 'vertical' }}
          />
          <button
            className="btn btn-primary btn-sm"
            style={{ marginTop: 10 }}
            onClick={() => { setKnowledgeSaved(true); setShowKnowledge(false); }}
            disabled={!knowledge.trim()}
          >
            Save and use this context
          </button>
          {knowledgeSaved && (
            <button
              className="btn btn-ghost btn-sm"
              style={{ marginTop: 8, marginLeft: 8 }}
              onClick={() => { setKnowledgeSaved(false); setKnowledge(''); }}
            >
              Clear context
            </button>
          )}
        </div>
      )}

      {knowledgeSaved && (
        <div style={{
          background: '#10b98115',
          border: '1px solid #10b98140',
          padding: '6px 16px',
          fontSize: 12,
          color: '#10b981',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}>
          <Sparkles size={12} /> Custom knowledge context active - {knowledge.length} characters loaded
          <button
            style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#10b981', fontSize: 12 }}
            onClick={() => { setKnowledgeSaved(false); setKnowledge(''); }}
          >
            Remove
          </button>
        </div>
      )}

      <div className="marketplace-chat-body">
        {messages.length === 0 && (
          <div className="marketplace-chat-empty">
            <Bot size={48} style={{ opacity: 0.15 }} />
            <h3 style={{ margin: '16px 0 8px', opacity: 0.6 }}>AI Support Agent</h3>
            <p className="text-muted" style={{ maxWidth: 340, textAlign: 'center', lineHeight: 1.7 }}>
              Ask by typing, or start a voice conversation and talk naturally.
            </p>
            {!conversationActive && (
              <div className="marketplace-suggestions">
                {[
                  'I want to build a gaming PC',
                  'Help me choose a CPU',
                  'What GPU should I buy?',
                  'Check compatibility for my parts',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    className="suggestion-chip"
                    onClick={() => { setInput(suggestion); setTimeout(() => inputRef.current?.focus(), 50); }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((msg, index) => (
          <div key={msg.id || index} className={`chat-bubble-wrap ${msg.role === 'client' ? 'user-side' : 'bot-side'}`}>
            {msg.role === 'assistant' && (
              <div className="bot-avatar-sm"><Bot size={14} /></div>
            )}
            <div className={`chat-bubble ${msg.role === 'client' ? 'user-bubble' : 'bot-bubble'}`}>
              <div style={{ lineHeight: 1.65 }}>
                {msg.role === 'assistant' ? (
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                ) : (
                  msg.content
                )}
              </div>
              {msg.sources && msg.sources.length > 0 && (
                <SourcesBlock sources={msg.sources} />
              )}
              {msg.role === 'assistant' && <OpenAIUsageBadge usage={msg.openai_usage} />}
            </div>
          </div>
        ))}

        {loading && (
          <div className="chat-bubble-wrap bot-side">
            <div className="bot-avatar-sm"><Bot size={14} /></div>
            <div className="chat-bubble bot-bubble typing-indicator">
              <span /><span /><span />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {statusNote ? <div className="agent-status-note" style={{ margin: '8px 16px 0' }}>{statusNote}</div> : null}
      {error ? <div className="form-error" style={{ margin: '8px 16px 0' }}>{error}</div> : null}

      {!conversationActive && (
        <form className="marketplace-chat-input" onSubmit={send}>
          <input
            ref={inputRef}
            className="form-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask anything..."
            disabled={loading}
            autoFocus
          />
          <button className="btn btn-primary" type="submit" disabled={!input.trim() || loading}>
            {loading ? <Loader size={16} className="spin-anim" /> : <Send size={16} />}
          </button>
        </form>
      )}
    </div>
  );
}

function SourcesBlock({ sources }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 8, borderTop: '1px solid var(--border-1)', paddingTop: 6 }}>
      <button
        onClick={() => setOpen((value) => !value)}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontSize: 11,
          color: 'var(--text-3)',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
        {sources.length} source{sources.length !== 1 ? 's' : ''} used
      </button>
      {open && (
        <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sources.map((source, index) => (
            <div key={index} style={{ fontSize: 11, padding: '4px 8px', background: 'var(--bg-2)', borderRadius: 6 }}>
              <span style={{ fontWeight: 600 }}>{source.problem}</span>
              {source.solution && <span className="text-muted"> - {source.solution.slice(0, 80)}...</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
