import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  Headphones,
  Loader,
  MessageSquare,
  Mic,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
  Ticket,
  User,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import OpenAIUsageBadge from '../../../shared/components/OpenAIUsageBadge';
import {
  createAgentTicket,
  getAgentHistory,
  requestAgentTts,
  sendAgentMessage,
  sendAgentVoiceTurn,
  submitFeedback,
} from '../api/teleopApi';
import { useAuth } from '../../../shared/auth/AuthContext';

const LIVE_TALK_SECONDS = 5;
const LIVE_TALK_SILENCE_MS = 900;
const BROWSER_TTS_START_TIMEOUT_MS = 1200;

function buildSeedMessage(name) {
  return {
    role: 'assistant',
    content: `Hello ${name || 'there'}! I'm Alex, your AI support assistant. How can I help you today?`,
    sources: null,
    match_quality: null,
    ticket_recommended: false,
    isSeed: true,
  };
}

function FeedbackWidget({ messageId, onSubmitted }) {
  const [hovered, setHovered] = useState(0);
  const [selected, setSelected] = useState(0);
  const [comment, setComment] = useState('');
  const [showComment, setShowComment] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleRate = (rating) => {
    setSelected(rating);
    setShowComment(true);
  };

  const handleSubmit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await submitFeedback({
        rating: selected,
        comment: comment.trim() || null,
        chat_msg_id: messageId || null,
      });
      setDone(true);
      onSubmitted?.();
    } catch {
      // silent
    } finally {
      setSubmitting(false);
    }
  };

  if (done) return <div className="agent-feedback-done">Thanks for your feedback!</div>;

  return (
    <div className="agent-feedback">
      <span className="agent-feedback-label">Rate this response</span>
      <div className="agent-feedback-stars">
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            className="agent-feedback-star"
            onMouseEnter={() => setHovered(score)}
            onMouseLeave={() => setHovered(0)}
            onClick={() => handleRate(score)}
          >
            <Star
              size={16}
              style={{
                color: score <= (hovered || selected) ? '#f59e0b' : 'var(--text-4)',
                fill: score <= (hovered || selected) ? '#f59e0b' : 'none',
                transition: 'color 120ms, fill 120ms',
              }}
            />
          </button>
        ))}
      </div>

      {showComment && !done ? (
        <div className="agent-feedback-comment-row">
          <input
            className="form-input agent-feedback-input"
            placeholder="Optional comment..."
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') handleSubmit();
            }}
          />
          <button
            className="btn btn-primary"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? <RefreshCw size={12} className="spin-anim" /> : 'Send'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MessageBubble({ msg, showFeedback, onEscalate, ticketSuccess }) {
  const isUser = msg.role === 'user';
  const [showSources, setShowSources] = useState(false);
  const [feedbackDone, setFeedbackDone] = useState(false);
  const hasSources = msg.sources && msg.sources.length > 0;

  return (
    <div className={`agent-msg-row ${isUser ? 'agent-msg-user' : 'agent-msg-bot'}`}>
      <div className="agent-msg-avatar">
        {isUser ? <User size={14} /> : <Bot size={14} />}
      </div>
      <div className="agent-msg-body">
        <div className="agent-msg-bubble">
          {isUser ? (
            msg.content
          ) : (
            <ReactMarkdown>{msg.content}</ReactMarkdown>
          )}
        </div>

        {!isUser && msg.ticket_recommended && onEscalate ? (
          ticketSuccess ? (
            <div className="ta-escalate-success">
              <ShieldCheck size={14} /> {ticketSuccess}
            </div>
          ) : (
            <button type="button" className="ta-escalate-btn" onClick={onEscalate}>
              <AlertTriangle size={14} />
              Escalate to manager
            </button>
          )
        ) : null}

        {!isUser && hasSources ? (
          <div className="agent-sources">
            <button className="agent-sources-toggle" onClick={() => setShowSources((value) => !value)}>
              {showSources ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              {showSources ? 'Hide' : 'Show'} sources ({msg.sources.length})
            </button>
            {showSources ? (
              <div className="agent-sources-list">
                {msg.sources.map((source, index) => (
                  <div key={index} className="agent-source-item">
                    <div className="agent-source-label">Problem</div>
                    <div className="agent-source-text">{source.problem}</div>
                    <div className="agent-source-label">Solution</div>
                    <div className="agent-source-text">{source.solution}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {!isUser && showFeedback && !feedbackDone ? (
          <FeedbackWidget messageId={msg.message_id} onSubmitted={() => setFeedbackDone(true)} />
        ) : null}

        {!isUser ? <OpenAIUsageBadge usage={msg.openai_usage} /> : null}

        {msg.created_at ? (
          <div className="agent-msg-time">
            {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="agent-msg-row agent-msg-bot">
      <div className="agent-msg-avatar">
        <Bot size={14} />
      </div>
      <div className="agent-msg-body">
        <div className="agent-msg-bubble agent-typing">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

export default function TeleopAgent() {
  const { currentUser } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [listening, setListening] = useState(false);
  const [conversationActive, setConversationActive] = useState(false);
  const [spokenRepliesEnabled, setSpokenRepliesEnabled] = useState(true);
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketProblem, setTicketProblem] = useState('');
  const [ticketDetails, setTicketDetails] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketSuccess, setTicketSuccess] = useState('');
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const activeStreamRef = useRef(null);
  const turnTimeoutRef = useRef(null);
  const turnCancelledRef = useRef(false);
  const chunksRef = useRef([]);
  const audioUrlRef = useRef(null);
  const audioElementRef = useRef(null);
  const conversationActiveRef = useRef(false);
  const speechRecognitionRef = useRef(null);
  const speechSilenceTimeoutRef = useRef(null);
  const speechTranscriptRef = useRef('');

  useEffect(() => {
    getAgentHistory()
      .then((res) => {
        if (res.data.length > 0) {
          setMessages(
            res.data.map((msg) => ({
              role: msg.role,
              content: msg.content,
              sources: msg.sources,
              match_quality: msg.match_quality ?? null,
              ticket_recommended: Boolean(msg.ticket_recommended),
              openai_usage: msg.openai_usage || null,
              message_id: msg.id,
              created_at: msg.created_at,
              isLatest: false,
              isSeed: false,
            }))
          );
        } else {
          setMessages([buildSeedMessage(currentUser?.first_name)]);
        }
      })
      .catch(() => {
        setMessages([buildSeedMessage(currentUser?.first_name)]);
      })
      .finally(() => setHistoryLoading(false));
  }, [currentUser]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, listening]);

  useEffect(() => {
    conversationActiveRef.current = conversationActive;
  }, [conversationActive]);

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
      .filter((msg) => !msg.isSeed && (msg.role === 'user' || msg.role === 'assistant'))
      .map((msg) => ({ role: msg.role, content: msg.content }));

  const latestAssistant = [...messages].reverse().find((msg) => msg.role === 'assistant' && !msg.isSeed);
  const latestUser = [...messages].reverse().find((msg) => msg.role === 'user' && !msg.isSeed);
  const latestAssistantHasSources = Boolean(latestAssistant?.sources?.length);

  const openTicketModal = () => {
    setTicketProblem(latestUser?.content || '');
    setTicketDetails('');
    setTicketSuccess('');
    setTicketOpen(true);
  };

  const markAssistantAsLatest = (assistantMessage) => {
    setMessages((prev) => [
      ...prev.map((item) => ({ ...item, isLatest: false })),
      assistantMessage,
    ]);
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

  async function playAssistantReply(text, { allowServerFallback = false } = {}) {
    if (!spokenRepliesEnabled || !text) return;

    try {
      setStatusNote('Speaking reply...');
      await speakWithBrowser(text);
      setStatusNote('Alex finished speaking.');
      return;
    } catch {
      // Browser speech is not available in every runtime; keep local Piper as fallback.
    }

    if (!allowServerFallback) {
      setStatusNote('Text reply is ready. Browser voice did not start quickly.');
      return;
    }

    try {
      setStatusNote('Synthesizing local Piper reply...');
      const response = await requestAgentTts(text);
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      const audioUrl = URL.createObjectURL(response.data);
      audioUrlRef.current = audioUrl;
      const audio = new Audio(audioUrl);
      audioElementRef.current = audio;
      await audio.play();
      await new Promise((resolve) => {
        audio.onended = resolve;
        audio.onerror = resolve;
      });
      setStatusNote('Alex finished speaking.');
    } catch {
      setStatusNote('Voice playback is unavailable, but the text reply is ready.');
    }
  }

  const resetConversation = () => {
    endConversation();
    setMessages([buildSeedMessage(currentUser?.first_name)]);
    setInput('');
    setError('');
    setTicketOpen(false);
    setTicketProblem('');
    setTicketDetails('');
    setTicketSuccess('');
    setStatusNote('Conversation reset.');
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading || listening) return;

    const userMessage = {
      role: 'user',
      content: text,
      sources: null,
      created_at: new Date().toISOString(),
      isLatest: false,
      isSeed: false,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setError('');
    setStatusNote('');
    setLoading(true);

    try {
      const response = await sendAgentMessage(text, buildConversationHistory());
      const assistantMessage = {
        role: 'assistant',
        content: response.data.reply,
        sources: response.data.sources,
        match_quality: response.data.match_quality ?? null,
        ticket_recommended: Boolean(response.data.ticket_recommended),
        openai_usage: response.data.openai_usage || null,
        message_id: response.data.message_id,
        created_at: new Date().toISOString(),
        isLatest: true,
        isSeed: false,
      };
      markAssistantAsLatest(assistantMessage);
      await playAssistantReply(response.data.reply, { allowServerFallback: true });
    } catch {
      setError("I'm sorry, I couldn't process your request. Please try again.");
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const submitVoiceTurn = async (audioFile) => {
    setLoading(true);
    setError('');
    setStatusNote('Transcribing with Faster-Whisper...');

    try {
      const formData = new FormData();
      formData.append('history_json', JSON.stringify(buildConversationHistory()));
      formData.append('file', audioFile);
      const response = await sendAgentVoiceTurn(formData);

      const userMessage = {
        role: 'user',
        content: response.data.user_transcript,
        sources: null,
        created_at: new Date().toISOString(),
        isLatest: false,
        isSeed: false,
      };
      const assistantMessage = {
        role: 'assistant',
        content: response.data.reply,
        sources: response.data.sources,
        match_quality: response.data.match_quality ?? null,
        ticket_recommended: Boolean(response.data.ticket_recommended),
        openai_usage: response.data.openai_usage || null,
        message_id: response.data.message_id,
        created_at: new Date().toISOString(),
        isLatest: true,
        isSeed: false,
      };

      setMessages((prev) => [
        ...prev.map((item) => ({ ...item, isLatest: false })),
        userMessage,
        assistantMessage,
      ]);

      setStatusNote(
        response.data.speech_rate
          ? `Voice turn ready. Faster-Whisper detected about ${Math.round(response.data.speech_rate)} wpm.`
          : 'Voice turn ready.'
      );
      await playAssistantReply(response.data.reply);
    } catch (err) {
      setError(err.response?.data?.detail || 'Voice processing failed. Please try again.');
    } finally {
      setLoading(false);
      if (conversationActiveRef.current) {
        setStatusNote('Listening for your next turn...');
        startListeningTurn();
      }
    }
  };

  const submitVoiceTranscript = async (text) => {
    const transcript = (text || '').trim();
    if (!transcript) {
      setStatusNote('No speech detected. Listening again...');
      if (conversationActiveRef.current) {
        startListeningTurn();
      }
      return;
    }

    const userMessage = {
      role: 'user',
      content: transcript,
      sources: null,
      created_at: new Date().toISOString(),
      isLatest: false,
      isSeed: false,
    };

    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);
    setError('');
    setStatusNote('Sending your words to Alex...');

    try {
      const response = await sendAgentMessage(transcript, buildConversationHistory());
      const assistantMessage = {
        role: 'assistant',
        content: response.data.reply,
        sources: response.data.sources,
        match_quality: response.data.match_quality ?? null,
        ticket_recommended: Boolean(response.data.ticket_recommended),
        openai_usage: response.data.openai_usage || null,
        message_id: response.data.message_id,
        created_at: new Date().toISOString(),
        isLatest: true,
        isSeed: false,
      };
      markAssistantAsLatest(assistantMessage);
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

  const stopListeningTurn = () => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {
        clearListeningResources();
        setListening(false);
      }
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      clearListeningResources();
      setListening(false);
    }
  };

  const startBrowserSpeechTurn = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return false;
    }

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
          setStatusNote('Got it. Alex is answering...');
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
      startRecordedAudioTurn();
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
      setStatusNote('Listening... Alex will answer as soon as you pause.');
      turnTimeoutRef.current = setTimeout(() => {
        if (speechRecognitionRef.current === recognition) {
          setStatusNote('Got it. Alex is answering...');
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

  const startRecordedAudioTurn = async () => {
    if (loading || listening || !conversationActiveRef.current) return;
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser does not support microphone recording for the agent.');
      return;
    }

    chunksRef.current = [];
    turnCancelledRef.current = false;
    setError('');
    setStatusNote(`Listening... you have ${LIVE_TALK_SECONDS} seconds to talk before Alex answers.`);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = async () => {
        const shouldCancel = turnCancelledRef.current;
        clearListeningResources();
        setListening(false);
        if (shouldCancel) {
          setStatusNote('Conversation ended.');
          return;
        }
        if (chunksRef.current.length === 0) {
          if (conversationActiveRef.current) {
            setStatusNote(`No audio was captured. Listening again for ${LIVE_TALK_SECONDS} seconds...`);
            startListeningTurn();
          }
          return;
        }
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], 'agent-voice-turn.webm', { type: 'audio/webm' });
        await submitVoiceTurn(file);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setListening(true);
      turnTimeoutRef.current = setTimeout(() => {
        if (recorder.state === 'recording') {
          setStatusNote(`${LIVE_TALK_SECONDS} seconds reached. Sending your turn to Alex...`);
          stopListeningTurn();
        }
      }, LIVE_TALK_SECONDS * 1000);
    } catch {
      setError('Microphone access was blocked. Allow microphone permissions and try again.');
      setStatusNote('');
      clearListeningResources();
      setListening(false);
    }
  };

  const startListeningTurn = async () => {
    if (loading || listening || !conversationActiveRef.current) return;
    turnCancelledRef.current = false;
    setError('');

    if (typeof window !== 'undefined' && startBrowserSpeechTurn()) {
      return;
    }

    await startRecordedAudioTurn();
  };

  const startConversation = async () => {
    if (conversationActiveRef.current) {
      return;
    }
    conversationActiveRef.current = true;
    setConversationActive(true);
    setStatusNote('Conversation started. Alex is listening for your first turn...');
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
    setStatusNote('Conversation ended.');
  };

  const replayLastAssistant = async () => {
    if (!latestAssistant) {
      setStatusNote('No assistant reply is available to replay yet.');
      return;
    }
    await playAssistantReply(latestAssistant.content);
  };

  const handleCreateTicket = async () => {
    const problem = ticketProblem.trim() || latestUser?.content?.trim();
    if (!problem) {
      setError('Please write the problem before sending the ticket to the manager.');
      return;
    }

    setTicketSubmitting(true);
    setError('');
    try {
      await createAgentTicket({
        title: problem.slice(0, 120),
        problem,
        details: ticketDetails.trim() || null,
        history: buildConversationHistory(),
        last_agent_reply: latestAssistant?.content || null,
        last_sources: latestAssistant?.sources || [],
      });
      setTicketSuccess('Ticket sent to the manager. They can complete it and add it to the knowledge base.');
      setTicketOpen(false);
      setTicketDetails('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not send the ticket to the manager.');
    } finally {
      setTicketSubmitting(false);
    }
  };

  const handleKey = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  if (historyLoading) {
    return (
      <div className="page">
        <div className="loading-state">
          <RefreshCw size={24} className="spin-anim" />
        </div>
      </div>
    );
  }

  return (
    <div className="ta-page">
      {/* ── Top bar ── */}
      <header className="ta-topbar">
        <div className="ta-topbar-left">
          <div className={`ta-orb ${listening ? 'is-listening' : conversationActive ? 'is-active' : ''}`}>
            <Bot size={20} />
          </div>
          <div className="ta-topbar-info">
            <h1>Alex</h1>
            <span>
              {listening
                ? 'Listening...'
                : conversationActive
                  ? 'Live session'
                  : 'AI Support Agent'}
            </span>
          </div>
        </div>
        <div className="ta-topbar-actions">
          <label className="ta-toggle">
            <input
              type="checkbox"
              checked={spokenRepliesEnabled}
              onChange={(event) => setSpokenRepliesEnabled(event.target.checked)}
            />
            <span><Volume2 size={13} /> Voice</span>
          </label>
          <button type="button" className="ta-action-btn" onClick={replayLastAssistant} title="Replay last reply">
            <Volume2 size={15} />
          </button>
          <button type="button" className="ta-action-btn" onClick={resetConversation} title="New conversation">
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            className={`ta-mic-btn ${conversationActive ? 'active' : ''}`}
            onClick={conversationActive ? endConversation : startConversation}
            disabled={loading}
          >
            <Mic size={15} />
            {conversationActive ? 'End talk' : 'Live talk'}
          </button>
        </div>
      </header>

      <div className="ta-body">
        {/* ── Chat area ── */}
        <div className="ta-chat">
          <div className="ta-messages">
            {messages.map((msg, index) => (
              <MessageBubble
                key={`${msg.role}-${index}-${msg.created_at || 'seed'}`}
                msg={msg}
                showFeedback={msg.role === 'assistant' && msg.isLatest}
                onEscalate={msg.ticket_recommended ? openTicketModal : null}
                ticketSuccess={ticketSuccess}
              />
            ))}
            {loading ? <TypingIndicator /> : null}
            <div ref={bottomRef} />
          </div>

          <div className="ta-composer">
            <div className="ta-input-row">
              <textarea
                ref={inputRef}
                className="ta-input"
                placeholder={conversationActive ? 'Live conversation is open...' : 'Describe the problem to solve... (Enter to send)'}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKey}
                rows={1}
                disabled={loading || listening}
              />
              <button
                type="button"
                className="ta-send-btn"
                onClick={handleSend}
                disabled={loading || listening || !input.trim()}
              >
                {loading ? <Loader size={16} className="spin-anim" /> : <Send size={16} />}
              </button>
            </div>

            {conversationActive ? (
              <div className="ta-live-note">
                <Radio size={13} />
                {listening
                  ? 'Listening now — pause briefly and your turn is sent automatically.'
                  : 'Alex will listen again after each reply.'}
              </div>
            ) : null}

            {statusNote ? <div className="ta-note">{statusNote}</div> : null}
            {error ? <div className="ta-note error">{error}</div> : null}
          </div>
        </div>

        {/* ── Sidebar ── */}
        <aside className="ta-sidebar">
          <div className="ta-side-card accent">
            <ShieldCheck size={18} />
            <div>
              <strong>{latestAssistantHasSources ? 'Sources matched' : 'Awaiting match'}</strong>
              <p>Answers checked against manager-approved knowledge.</p>
            </div>
          </div>
          <div className="ta-side-card">
            <MessageSquare size={18} />
            <div>
              <strong>{messages.filter((msg) => msg.role === 'user').length} user turns</strong>
              <p>Every reply can be replayed, rated, or turned into a ticket.</p>
            </div>
          </div>
          <div className="ta-side-card">
            <Headphones size={18} />
            <div>
              <strong>{spokenRepliesEnabled ? 'Voice replies on' : 'Text only'}</strong>
              <p>Browser speech for faster practice loops.</p>
            </div>
          </div>
          <div className="ta-side-tip">
            <Zap size={16} />
            <p>Describe the exact customer issue, then open sources if Alex returns a match.</p>
          </div>
        </aside>
      </div>

      {ticketOpen ? (
        <div className="ta-ticket-overlay" onClick={() => setTicketOpen(false)}>
          <div className="ta-ticket-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ta-ticket-modal-head">
              <div>
                <strong><Ticket size={15} /> Escalate to manager</strong>
                <span>
                  {!latestAssistantHasSources || latestAssistant?.match_quality === 'none'
                    ? 'No knowledge base match found — send this issue to your manager.'
                    : latestAssistant?.match_quality === 'weak'
                      ? 'Only a weak match — let the manager review this.'
                      : 'Send this issue to the manager.'}
                </span>
              </div>
              <button type="button" className="ta-ticket-close" onClick={() => setTicketOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <label className="ta-ticket-label">Problem</label>
            <textarea
              className="ta-ticket-input"
              rows={3}
              value={ticketProblem}
              onChange={(event) => setTicketProblem(event.target.value)}
              placeholder="Describe the problem..."
            />
            <label className="ta-ticket-label">Extra details (optional)</label>
            <textarea
              className="ta-ticket-input"
              rows={2}
              value={ticketDetails}
              onChange={(event) => setTicketDetails(event.target.value)}
              placeholder="Any additional context for the manager..."
            />
            {error ? <div className="ta-note error" style={{ margin: 0 }}>{error}</div> : null}
            <div className="ta-ticket-modal-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTicketOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleCreateTicket} disabled={ticketSubmitting}>
                {ticketSubmitting ? <Loader size={14} className="spin-anim" /> : 'Send to manager'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
