import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Loader,
  Mic,
  Monitor,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  createDesktopFraudRule,
  deleteDesktopFraudRule,
  downloadDesktopTranscript,
  getActiveDesktopMachines,
  getDesktopFraudRules,
  getDesktopSessions,
  getDesktopTranscript,
  getLiveAgents,
  scanDesktopFraud,
} from '../api/desktopApi';

function saveTranscriptBlob(blob, sessionId) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `voice-mixer-transcript-${sessionId || 'session'}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function desktopAgentKey(agent) {
  return agent?.user_id || agent?.session_id || agent?.machine_id;
}

function ConnectionBadge({ status }) {
  const connected = status === 'connected';
  const reconnecting = status === 'reconnecting';
  const Icon = connected ? Wifi : reconnecting ? RefreshCw : WifiOff;
  return (
    <span className={`admin-connection-pill ${connected ? 'connected' : reconnecting ? 'reconnecting' : 'offline'}`}>
      <Icon size={15} className={reconnecting ? 'spin-anim' : ''} />
      {connected ? 'Connected' : reconnecting ? 'Reconnecting' : 'Disconnected'}
    </span>
  );
}

function TranscriptActions({ sessionId }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [transcript, setTranscript] = useState(null);
  const [error, setError] = useState('');

  const loadTranscript = async () => {
    if (!sessionId) return;
    setLoading(true);
    setError('');
    try {
      const res = await getDesktopTranscript(sessionId);
      setTranscript(res.data);
      setOpen(true);
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load transcript.');
    } finally {
      setLoading(false);
    }
  };

  const downloadTranscript = async () => {
    if (!sessionId) return;
    setDownloading(true);
    setError('');
    try {
      const res = await downloadDesktopTranscript(sessionId);
      saveTranscriptBlob(res.data, sessionId);
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not download transcript.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="admin-transcript-actions">
      <div>
        <button className="admin-link-btn" type="button" onClick={loadTranscript} disabled={!sessionId || loading}>
          <FileText size={14} />
          {loading ? 'Loading...' : 'Read'}
        </button>
        <button className="admin-link-btn" type="button" onClick={downloadTranscript} disabled={!sessionId || downloading}>
          <Download size={14} />
          {downloading ? 'Downloading...' : 'Download'}
        </button>
      </div>
      {error && <small className="admin-error-text">{error}</small>}
      {open && transcript && (
        <div className="admin-transcript-box">
          <div>
            <strong>Full STT conversation ({transcript.chunk_count || 0} chunks)</strong>
            <button type="button" onClick={() => setOpen(false)}>Close</button>
          </div>
          <pre>{transcript.full_text || 'No STT text has been captured for this session yet.'}</pre>
        </div>
      )}
    </div>
  );
}

function FraudRulePanel({ rules, phrase, setPhrase, description, setDescription, onAddRule, onDeleteRule, loading, error }) {
  return (
    <section className="admin-panel admin-fraud-panel">
      <div className="admin-panel-head">
        <div>
          <span className="admin-section-label">Detection prompt</span>
          <h2>Live STT monitoring rules</h2>
          <p>Track sensitive terms, bad words or personal data in live desktop conversations.</p>
        </div>
        <ShieldCheck size={24} />
      </div>
      <form className="admin-fraud-form" onSubmit={onAddRule}>
        <div className="admin-choice-row">
          {['Bad words', 'Personal data'].map((example) => (
            <button key={example} type="button" onClick={() => setPhrase(example)}>
              {example}
            </button>
          ))}
        </div>
        <label className="admin-field">
          <span>Phrase or instruction</span>
          <textarea value={phrase} onChange={(event) => setPhrase(event.target.value)} rows={3} placeholder="Example: personal data" />
        </label>
        <label className="admin-field">
          <span>Optional note</span>
          <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Captures names, passwords, emails..." />
        </label>
        {error && <div className="admin-alert error">{error}</div>}
        <button className="admin-btn admin-btn-primary" type="submit" disabled={loading || !phrase.trim()}>
          <Plus size={16} />
          {loading ? 'Adding...' : 'Add rule'}
        </button>
      </form>
      <div className="admin-rule-list">
        {rules.map((rule) => (
          <span key={rule.id} className="admin-rule-pill" title={rule.description || rule.phrase}>
            {rule.phrase}
            <button type="button" onClick={() => onDeleteRule(rule.id)} aria-label={`Delete ${rule.phrase}`}>
              <Trash2 size={13} />
            </button>
          </span>
        ))}
        {!rules.length && <span className="admin-muted-note">No monitoring rules yet.</span>}
      </div>
    </section>
  );
}

function AgentCard({ agent }) {
  const transcripts = agent.transcripts || [];
  const detections = agent.fraud_detections || [];
  const transcriptEndRef = useRef(null);
  const activeSince = agent.active_since || agent.started_at
    ? new Date(agent.active_since || agent.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '-';

  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcripts.length]);

  return (
    <article className="admin-desktop-agent admin-desktop-agent--expanded">
      <div className="admin-desktop-agent-head">
        <span className="admin-avatar">{(agent.user_name || agent.teleop_name || 'VM').slice(0, 2).toUpperCase()}</span>
        <div>
          <strong>{agent.user_name || agent.teleop_name || 'Anonymous machine'}</strong>
          <small>{agent.machine_name || agent.machine_id || agent.session_id}</small>
        </div>
        <span className="admin-live-pill">In call</span>
      </div>
      <small className="admin-muted-note">Active since {activeSince}</small>

      <div className="admin-agent-columns">
        {/* ── Live Transcript Panel ── */}
        <div className="admin-live-transcript-panel">
          <div className="admin-live-transcript-header">
            <span><FileText size={14} /> Live Transcript</span>
            <small>{transcripts.length} message{transcripts.length !== 1 ? 's' : ''}</small>
          </div>
          <div className="admin-live-transcript-scroll">
            {transcripts.length > 0 ? (
              transcripts.map((line, index) => {
                const isAgent = line.includes('agent:');
                return (
                  <div key={`${line}-${index}`} className={`transcript-line ${isAgent ? 'speaker-agent' : 'speaker-other'}`}>
                    <span className="transcript-dot" />
                    <p>{line}</p>
                  </div>
                );
              })
            ) : (
              <div className="admin-empty-state compact">
                <Mic size={20} />
                <span>Waiting for speech...</span>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>
        </div>

        {/* ── Fraud Detections Panel ── */}
        <div className="admin-fraud-detections-panel">
          <div className="admin-fraud-detections-header">
            <span><ShieldAlert size={14} /> Fraud Detections</span>
            {detections.length > 0 && <small className="fraud-count-badge">{detections.length}</small>}
          </div>
          <div className="admin-fraud-detections-scroll">
            {detections.length > 0 ? (
              detections.map((item, index) => (
                <div key={item.id || index} className="fraud-detection-item">
                  <div className="fraud-detection-icon">
                    <AlertTriangle size={14} />
                  </div>
                  <div className="fraud-detection-body">
                    <strong>{item.matched_text || item.phrase}</strong>
                    {item.rule_phrase && <small>Rule: {item.rule_phrase}</small>}
                    {item.detected_at && (
                      <small className="fraud-detection-time">
                        {new Date(item.detected_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </small>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="admin-empty-state compact fraud-clean">
                <CheckCircle2 size={20} />
                <span>No detections</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <TranscriptActions sessionId={agent.session_id} />
    </article>
  );
}

function LiveMonitorTab() {
  const [agents, setAgents] = useState({});
  const [fraudRules, setFraudRules] = useState([]);
  const [fraudPhrase, setFraudPhrase] = useState('');
  const [fraudDescription, setFraudDescription] = useState('');
  const [fraudLoading, setFraudLoading] = useState(false);
  const [fraudError, setFraudError] = useState('');
  const [wsStatus, setWsStatus] = useState('disconnected');
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const unmountedRef = useRef(false);

  const mergeAgents = useCallback((list) => {
    const map = {};
    (list || []).forEach((agent) => {
      if (agent.status !== 'in_call') return;
      const key = desktopAgentKey(agent);
      if (!key) return;
      map[key] = {
        ...agent,
        transcripts: agent.recent_transcripts || (agent.last_transcript ? [agent.last_transcript] : []),
        fraud_detections: agent.fraud_detections || [],
      };
    });
    setAgents(map);
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await getLiveAgents();
      mergeAgents(res.data);
    } catch {
      // websocket state shows connectivity
    }
  }, [mergeAgents]);

  const loadFraudRules = useCallback(async () => {
    try {
      const res = await getDesktopFraudRules();
      setFraudRules(res.data || []);
    } catch (err) {
      setFraudError(err.response?.data?.detail || 'Could not load detection rules.');
    }
  }, []);

  const addFraudRule = async (event) => {
    event.preventDefault();
    const phrase = fraudPhrase.trim();
    if (!phrase) return;
    setFraudLoading(true);
    setFraudError('');
    try {
      await createDesktopFraudRule({ phrase, description: fraudDescription.trim() || null });
      setFraudPhrase('');
      setFraudDescription('');
      await loadFraudRules();
      await loadSnapshot();
    } catch (err) {
      setFraudError(err.response?.data?.detail || 'Could not add detection rule.');
    } finally {
      setFraudLoading(false);
    }
  };

  const removeFraudRule = async (ruleId) => {
    try {
      await deleteDesktopFraudRule(ruleId);
      await loadFraudRules();
    } catch (err) {
      setFraudError(err.response?.data?.detail || 'Could not delete detection rule.');
    }
  };

  const mergeFraudDetections = useCallback((detections) => {
    if (!detections?.length) return;
    setAgents((prev) => {
      const next = { ...prev };
      detections.forEach((detection) => {
        const key = detection.user_id || detection.session_id || detection.machine_id;
        if (!key) return;
        const current = next[key] || {
          session_id: detection.session_id,
          user_id: detection.user_id,
          teleop_name: detection.teleop_name,
          machine_id: detection.machine_id,
          machine_name: detection.machine_name,
          status: 'in_call',
          transcripts: [],
          fraud_detections: [],
        };
        const existing = current.fraud_detections || [];
        if (existing.some((item) => item.id === detection.id)) return;
        next[key] = { ...current, fraud_detections: [detection, ...existing].slice(0, 20) };
      });
      return next;
    });
  }, []);

  const connect = useCallback(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) return;
    const ws = new WebSocket(`ws://localhost:8000/api/desktop/ws/monitor?token=${token}`);
    wsRef.current = ws;
    ws.onopen = () => !unmountedRef.current && setWsStatus('connected');
    ws.onmessage = (event) => {
      if (unmountedRef.current) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      const type = msg.type || msg.event;
      const payload = msg.data || msg;
      if (type === 'ping' || type === 'user_authenticated') return;
      if (type === 'snapshot') return mergeAgents(msg.agents || payload || []);
      if (type === 'fraud_detections') return mergeFraudDetections(msg.detections || payload.detections || []);
      if (type === 'status_update') {
        const key = desktopAgentKey(payload);
        if (!key) return;
        setAgents((prev) => {
          if (payload.status !== 'in_call') {
            const next = { ...prev };
            delete next[key];
            return next;
          }
          return { ...prev, [key]: { ...(prev[key] || {}), ...payload, transcripts: prev[key]?.transcripts || [] } };
        });
      }
      if (type === 'transcript_chunk') {
        const key = desktopAgentKey(payload);
        const chunk = payload.chunk || {};
        const text = chunk.text || payload.text;
        if (!key || !text) return;
        const line = `[${chunk.timestamp || new Date().toISOString()}] ${chunk.speaker || payload.speaker || 'agent'}: ${text}`;
        setAgents((prev) => {
          const current = prev[key] || payload;
          return {
            ...prev,
            [key]: { ...current, ...payload, status: 'in_call', transcripts: [...(current.transcripts || []), line].slice(-40) },
          };
        });
        mergeFraudDetections(payload.fraud_detections || []);
      }
      if (type === 'call_end' || type === 'session_end') {
        const key = desktopAgentKey(payload);
        if (!key) return;
        setAgents((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    };
    ws.onclose = () => {
      if (unmountedRef.current) return;
      setWsStatus('reconnecting');
      reconnectTimer.current = setTimeout(() => !unmountedRef.current && connect(), 3000);
    };
  }, [mergeAgents, mergeFraudDetections]);

  useEffect(() => {
    unmountedRef.current = false;
    loadSnapshot();
    loadFraudRules();
    const poll = setInterval(async () => {
      try { await scanDesktopFraud(); } catch { /* ignore */ }
      loadSnapshot();
    }, 10000);
    connect();
    return () => {
      unmountedRef.current = true;
      clearInterval(poll);
      clearTimeout(reconnectTimer.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [connect, loadFraudRules, loadSnapshot]);

  const agentList = Object.values(agents);

  return (
    <div className="admin-desktop-stack">
      <FraudRulePanel
        rules={fraudRules}
        phrase={fraudPhrase}
        setPhrase={setFraudPhrase}
        description={fraudDescription}
        setDescription={setFraudDescription}
        onAddRule={addFraudRule}
        onDeleteRule={removeFraudRule}
        loading={fraudLoading}
        error={fraudError}
      />
      <section className="admin-panel">
        <div className="admin-desktop-status">
          <article className="admin-stat-card blue"><Monitor size={22} /><div><strong>{agentList.length}</strong><span>Active conversations</span></div></article>
          <article className="admin-stat-card green"><Activity size={22} /><div><strong>{agentList.length}</strong><span>Streaming STT</span></div></article>
          <ConnectionBadge status={wsStatus} />
        </div>
      </section>
      {agentList.length > 0 ? (
        <section className="admin-agent-grid">
          {agentList.map((agent) => <AgentCard key={desktopAgentKey(agent)} agent={agent} />)}
        </section>
      ) : (
        <section className="admin-panel">
          <div className="admin-empty-state">
            <Monitor size={34} />
            <strong>No active STT conversation</strong>
            <p>{wsStatus === 'connected' ? 'Waiting for active desktop conversations.' : 'Check backend websocket connection.'}</p>
          </div>
        </section>
      )}
    </div>
  );
}

function SessionLogTab() {
  const [sessions, setSessions] = useState([]);
  const [activeMachines, setActiveMachines] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getDesktopSessions(), getActiveDesktopMachines()])
      .then(([sessionsRes, activeRes]) => {
        setSessions(sessionsRes.data);
        setActiveMachines(activeRes.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="admin-empty-state compact"><Loader className="spin-anim" size={24} /></div>;
  }

  return (
    <div className="admin-desktop-stack">
      <section className="admin-stat-grid three">
        <article className="admin-stat-card blue"><Monitor size={22} /><div><strong>{activeMachines.length}</strong><span>Active machines</span></div></article>
        <article className="admin-stat-card green"><Activity size={22} /><div><strong>{sessions.filter((session) => session.is_active).length}</strong><span>Live sessions</span></div></article>
        <article className="admin-stat-card cyan"><Clock size={22} /><div><strong>{Math.round(sessions.reduce((acc, session) => acc + (session.duration_seconds || 0), 0) / 3600)}h</strong><span>Total engine time</span></div></article>
      </section>
      <section className="admin-dashboard-grid">
        <article className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <span className="admin-section-label">Session history</span>
              <h2>Recent activity log</h2>
            </div>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr><th>Machine</th><th>Status</th><th>Started</th><th>Duration</th><th>Version</th><th>Transcript</th></tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td><strong>{session.machine_name}</strong><small>{session.machine_id?.slice(0, 12)}...</small></td>
                    <td>{session.is_active ? <span className="admin-live-pill">Live</span> : <span className="admin-current-pill">Ended</span>}</td>
                    <td>{new Date(session.started_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td>{session.duration_seconds ? `${Math.floor(session.duration_seconds / 60)}m ${session.duration_seconds % 60}s` : '-'}</td>
                    <td>v{session.app_version}</td>
                    <td><TranscriptActions sessionId={session.session_id} /></td>
                  </tr>
                ))}
                {!sessions.length && <tr><td colSpan={6}><div className="admin-empty-state compact">No sessions recorded yet.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </article>
        <aside className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <span className="admin-section-label">Live nodes</span>
              <h2>Connected engines</h2>
            </div>
          </div>
          <div className="admin-doc-list">
            {activeMachines.map((machine) => (
              <div key={machine.machine_id} className="admin-doc-row">
                <span className="admin-doc-icon"><CheckCircle2 size={18} /></span>
                <span><strong>{machine.machine_name}</strong><small>Active since {new Date(machine.started_at).toLocaleTimeString()}</small></span>
              </div>
            ))}
            {!activeMachines.length && <div className="admin-empty-state compact"><XCircle size={26} /><strong>No active nodes</strong></div>}
          </div>
        </aside>
      </section>
    </div>
  );
}

export default function AdminDesktopUsage() {
  const [tab, setTab] = useState('live');

  return (
    <div className="admin-page admin-desktop-page">
      <section className="admin-page-hero compact">
        <div>
          <span className="admin-kicker">
            <Monitor size={16} />
            Desktop telemetry
          </span>
          <h1>Voice Mixer engine monitor.</h1>
          <p>Watch live desktop STT sessions, detection rules and engine activity in the same modern admin theme.</p>
        </div>
      </section>
      <div className="admin-tabs desktop-tabs">
        <button className={tab === 'live' ? 'active' : ''} type="button" onClick={() => setTab('live')}>
          <Activity size={15} />
          Live monitor
        </button>
        <button className={tab === 'log' ? 'active' : ''} type="button" onClick={() => setTab('log')}>
          <Clock size={15} />
          Session log
        </button>
      </div>
      {tab === 'live' ? <LiveMonitorTab /> : <SessionLogTab />}
    </div>
  );
}
