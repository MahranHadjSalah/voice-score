import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Loader,
  MessageSquare,
  Mic,
  PauseCircle,
  PhoneCall,
  PlayCircle,
  Send,
  Settings2,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  getCoachingOverview,
  getLiveCoachingBootstrap,
  requestLiveCoachingTts,
  requestLiveCoachingTurn,
} from '../api/teleopApi';
import OpenAIUsageBadge from '../../../shared/components/OpenAIUsageBadge';

function metricValue(value, suffix = '') {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'n/a';
  }
  return `${Math.round(value)}${suffix}`;
}

function MetricTile({ label, value, hint }) {
  return (
    <div className="live-coach-metric">
      <span className="live-coach-metric-label">{label}</span>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

function ScenarioCard({ item, selected, onSelect }) {
  return (
    <button
      type="button"
      className={`live-coach-scenario ${selected ? 'selected' : ''}`}
      onClick={() => onSelect(item.slug)}
    >
      <div className="live-coach-scenario-top">
        <strong>{item.title}</strong>
        <span>{item.difficulty}</span>
      </div>
      <p>{item.goal}</p>
      <small>{item.brief}</small>
    </button>
  );
}

export default function UserCoaching() {
  const [overview, setOverview] = useState(null);
  const [bootstrap, setBootstrap] = useState(null);
  const [mode, setMode] = useState('guided');
  const [scenarioSlug, setScenarioSlug] = useState('');
  const [conversation, setConversation] = useState([]);
  const [turnAnalysis, setTurnAnalysis] = useState(null);
  const [textInput, setTextInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const localAudioRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [overviewRes, bootstrapRes] = await Promise.all([
          getCoachingOverview(),
          getLiveCoachingBootstrap(),
        ]);
        if (!mounted) {
          return;
        }
        setOverview(overviewRes.data);
        setBootstrap(bootstrapRes.data);
        setScenarioSlug(bootstrapRes.data.default_scenario || bootstrapRes.data.scenarios?.[0]?.slug || '');
      } catch (err) {
        if (!mounted) {
          return;
        }
        setError(err.response?.data?.detail || 'Unable to load live coaching.');
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
      if (localAudioRef.current) {
        URL.revokeObjectURL(localAudioRef.current);
        localAudioRef.current = null;
      }
    };
  }, []);

  const scenarios = bootstrap?.scenarios || [];
  const selectedScenario =
    scenarios.find((item) => item.slug === scenarioSlug) ||
    scenarios[0] ||
    null;

  const backendHistory = useMemo(
    () =>
      conversation
        .filter((item) => item.role === 'user' || item.role === 'assistant')
        .map((item) => ({ role: item.role, content: item.content })),
    [conversation]
  );

  async function speakText(text) {
    if (!autoSpeak || !text) {
      return;
    }
    try {
      const response = await requestLiveCoachingTts(text);
      if (localAudioRef.current) {
        URL.revokeObjectURL(localAudioRef.current);
      }
      const audioUrl = URL.createObjectURL(response.data);
      localAudioRef.current = audioUrl;
      const audio = new Audio(audioUrl);
      await audio.play();
      return;
    } catch {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.97;
      utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
    }
  }

  function resetSession() {
    setConversation([]);
    setTurnAnalysis(null);
    setTextInput('');
    setError('');
    if (localAudioRef.current) {
      URL.revokeObjectURL(localAudioRef.current);
      localAudioRef.current = null;
    }
  }

  async function submitTurn({ text = '', audioFile = null } = {}) {
    if (!selectedScenario || busy) {
      return;
    }
    if (!audioFile && !text.trim() && conversation.length > 0) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      const fd = new FormData();
      fd.append('mode', mode);
      fd.append('scenario_slug', selectedScenario.slug);
      fd.append('history_json', JSON.stringify(backendHistory));
      if (text.trim()) {
        fd.append('text_input', text.trim());
      }
      if (audioFile) {
        fd.append('file', audioFile);
      }

      const response = await requestLiveCoachingTurn(fd);
      const data = response.data;
      const nextConversation = [...conversation];

      if (data.user_transcript) {
        nextConversation.push({
          id: `${Date.now()}-user`,
          role: 'user',
          content: data.user_transcript,
          analysis: data.turn_analysis,
        });
      }

      nextConversation.push({
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: data.assistant.spoken_reply,
        coachFeedback: data.assistant.coach_feedback,
        nextAction: data.assistant.next_action,
        focus: data.assistant.focus,
        openai_usage: data.openai_usage || null,
      });

      setConversation(nextConversation);
      setTurnAnalysis(data.turn_analysis || null);
      setBootstrap((prev) => (prev ? { ...prev, engine: data.engine } : prev));
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              recommended_exercises: data.recommended_exercises || prev.recommended_exercises,
            }
          : prev
      );

      if (text.trim()) {
        setTextInput('');
      }

      await speakText(data.assistant.spoken_reply);
    } catch (err) {
      setError(err.response?.data?.detail || 'The live coach could not process this turn.');
    } finally {
      setBusy(false);
    }
  }

  async function startRecording() {
    if (busy) {
      return;
    }

    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], 'live-coaching-turn.webm', { type: 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());
        await submitTurn({ audioFile: file });
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone access was blocked. Allow microphone permissions and try again.');
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  if (loading) {
    return (
      <div className="page">
        <div className="card">
          <div className="loading">
            <div className="spinner" />
            Loading live coaching workspace...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Voice Coaching</h1>
          <p className="page-subtitle">
            Real-time coaching for teleoperators using the configured OpenAI model, voice input, and spoken feedback.
          </p>
        </div>
      </div>

      <div className="live-coach-shell">
        <div className="card live-coach-command">
          <div className="live-coach-command-copy">
            <span className="live-coach-kicker">
              <Bot size={14} />
              AI coach
            </span>
            <h2>Train with an interactive voice coach and simulated callers</h2>
            <p>
              Speak into the microphone, let the backend transcribe your turn, then receive a response from the
              configured coaching model. The browser reads the reply back aloud for a natural practice loop.
            </p>
          </div>

          <div className="live-coach-command-grid">
            <div className="live-coach-command-card">
              <span>Engine</span>
              <strong>{bootstrap?.engine?.ready ? 'Ready' : 'Starting / offline'}</strong>
              <small>{bootstrap?.engine?.model || 'local model'}</small>
            </div>
            <div className="live-coach-command-card">
              <span>Mode</span>
              <strong>{mode === 'guided' ? 'Guided coach' : 'Call simulation'}</strong>
              <small>{selectedScenario?.title || 'Choose a scenario'}</small>
            </div>
            <div className="live-coach-command-card">
              <span>Turns</span>
              <strong>{conversation.filter((item) => item.role === 'assistant').length}</strong>
              <small>Interactive replies in this session</small>
            </div>
          </div>
        </div>

        <div className="live-coach-grid">
          <div className="live-coach-main">
            <div className="card live-coach-controls">
              <div className="card-header">
                <h2 className="card-title">Session Setup</h2>
              </div>

              <div className="live-coach-mode-row">
                <button
                  type="button"
                  className={`live-coach-mode ${mode === 'guided' ? 'active' : ''}`}
                  onClick={() => setMode('guided')}
                >
                  <Sparkles size={16} />
                  Guided Coaching
                </button>
                <button
                  type="button"
                  className={`live-coach-mode ${mode === 'simulation' ? 'active' : ''}`}
                  onClick={() => setMode('simulation')}
                >
                  <PhoneCall size={16} />
                  Call Simulation
                </button>
              </div>

              <div className="live-coach-scenarios">
                {scenarios.map((item) => (
                  <ScenarioCard
                    key={item.slug}
                    item={item}
                    selected={item.slug === scenarioSlug}
                    onSelect={setScenarioSlug}
                  />
                ))}
              </div>

              <div className="live-coach-toggle-row">
                <label className="live-coach-toggle">
                  <input
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={(event) => setAutoSpeak(event.target.checked)}
                  />
                  <span>
                    <Volume2 size={15} />
                    Speak replies with local voice
                  </span>
                </label>

                <button type="button" className="btn btn-ghost" onClick={resetSession}>
                  <Settings2 size={16} />
                  Reset Session
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !selectedScenario}
                  onClick={() => submitTurn()}
                >
                  {busy ? <Loader size={16} className="spin-anim" /> : <PlayCircle size={16} />}
                  {conversation.length === 0 ? 'Start Session' : 'Next Prompt'}
                </button>
              </div>
            </div>

            <div className="card live-coach-stage">
              <div className="card-header">
                <h2 className="card-title">Live Conversation</h2>
                <span className={`live-coach-engine ${bootstrap?.engine?.ready ? 'ready' : 'offline'}`}>
                  <Activity size={14} />
                  {bootstrap?.engine?.ready ? 'OpenAI model ready' : 'OpenAI model not ready yet'}
                </span>
              </div>

              <div className="live-coach-transcript">
                {conversation.length === 0 ? (
                  <div className="live-coach-empty">
                    <Bot size={22} />
                    <strong>No session started yet</strong>
                    <p>Choose a mode, pick a scenario, then start a session or record your first answer.</p>
                  </div>
                ) : (
                  conversation.map((item) => (
                    <div
                      key={item.id}
                      className={`live-coach-msg ${item.role === 'assistant' ? 'assistant' : 'user'}`}
                    >
                      <div className="live-coach-msg-role">
                        {item.role === 'assistant' ? (
                          <>
                            <Bot size={15} />
                            AI Coach
                          </>
                        ) : (
                          <>
                            <MessageSquare size={15} />
                            You
                          </>
                        )}
                      </div>
                      <div className="live-coach-msg-body">
                        <p>{item.content}</p>
                        {item.coachFeedback ? (
                          <div className="live-coach-msg-note">
                            <strong>Coach note</strong>
                            <span>{item.coachFeedback}</span>
                          </div>
                        ) : null}
                        {item.nextAction ? (
                          <div className="live-coach-msg-note">
                            <strong>Next action</strong>
                            <span>{item.nextAction}</span>
                          </div>
                        ) : null}
                        {item.analysis ? (
                          <div className="live-coach-inline-metrics">
                            <span>{metricValue(item.analysis.speech_rate, ' wpm')} pace</span>
                            <span>{metricValue(item.analysis.hesitation_count)} fillers</span>
                            <span>{metricValue(item.analysis.clarity_score, '%')} clarity</span>
                          </div>
                        ) : null}
                        {item.role === 'assistant' ? <OpenAIUsageBadge usage={item.openai_usage} compact /> : null}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="live-coach-composer">
                <div className="live-coach-composer-row">
                  <input
                    className="form-input"
                    placeholder="Type a response if you do not want to use the microphone..."
                    value={textInput}
                    onChange={(event) => setTextInput(event.target.value)}
                    disabled={busy || recording}
                  />
                  <button
                    type="button"
                    className={`btn ${recording ? 'btn-danger' : 'btn-ghost'}`}
                    disabled={busy}
                    onClick={recording ? stopRecording : startRecording}
                  >
                    {recording ? <PauseCircle size={16} /> : <Mic size={16} />}
                    {recording ? 'Stop Recording' : 'Record Voice'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || recording || !textInput.trim()}
                    onClick={() => submitTurn({ text: textInput })}
                  >
                    {busy ? <Loader size={16} className="spin-anim" /> : <Send size={16} />}
                    Send
                  </button>
                </div>
                {recording ? <div className="live-coach-recording">Recording... speak naturally, then stop to send.</div> : null}
                {error ? <div className="form-error">{error}</div> : null}
              </div>
            </div>
          </div>

          <div className="live-coach-side">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Baseline Voice Snapshot</h2>
              </div>
              <div className="live-coach-metrics-grid">
                <MetricTile
                  label="Overall"
                  value={metricValue(bootstrap?.latest_analysis?.overall_score, '%')}
                  hint="latest persisted analysis"
                />
                <MetricTile
                  label="Clarity"
                  value={metricValue(bootstrap?.latest_analysis?.clarity_score, '%')}
                  hint="clean articulation"
                />
                <MetricTile
                  label="Speech Rate"
                  value={metricValue(bootstrap?.latest_analysis?.speech_rate, ' wpm')}
                  hint="target 120-150"
                />
                <MetricTile
                  label="Call Center"
                  value={metricValue(bootstrap?.latest_analysis?.call_center_score, '%')}
                  hint="professional tone"
                />
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Last Live Turn</h2>
              </div>
              <div className="live-coach-metrics-grid">
                <MetricTile
                  label="Pace"
                  value={metricValue(turnAnalysis?.speech_rate, ' wpm')}
                  hint="current response speed"
                />
                <MetricTile
                  label="Fillers"
                  value={metricValue(turnAnalysis?.hesitation_count)}
                  hint="keep this low"
                />
                <MetricTile
                  label="Clarity"
                  value={metricValue(turnAnalysis?.clarity_score, '%')}
                  hint="pronunciation quality"
                />
                <MetricTile
                  label="Neutrality"
                  value={metricValue(turnAnalysis?.neutrality_score, '%')}
                  hint="steady service tone"
                />
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Recommended Practice</h2>
              </div>
              <div className="live-coach-recommendations">
                {(overview?.recommended_exercises || bootstrap?.recommended_exercises || []).map((item) => (
                  <div key={item.id} className="live-coach-recommendation">
                    <strong>{item.title}</strong>
                    <p>{item.recommendation_reason || item.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Coaching Progress</h2>
              </div>
              <div className="live-coach-metrics-grid">
                <MetricTile label="Total XP" value={metricValue(overview?.summary?.total_xp)} />
                <MetricTile label="Streak" value={metricValue(overview?.summary?.active_streak)} />
                <MetricTile label="Sessions" value={metricValue(overview?.summary?.completed_sessions)} />
                <MetricTile label="Mastered" value={metricValue(overview?.summary?.mastered_exercises)} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
