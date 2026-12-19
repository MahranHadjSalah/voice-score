import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, MicOff, Square, Upload, ChevronDown, ChevronUp, BarChart3, FileAudio } from 'lucide-react';
import { uploadAudio } from '../../shared/api/desktopApi.js';

// ─── Score ring ───────────────────────────────────────────────────────────────
function ScoreRing({ score }) {
  const s = Number(score ?? 0);
  const color = s >= 70 ? 'var(--green)' : s >= 40 ? 'var(--yellow)' : 'var(--red)';
  return (
    <div style={{
      width: 110, height: 110, borderRadius: '50%',
      border: `5px solid ${color}`,
      background: `${color}18`,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      flexShrink: 0,
    }}>
      <span style={{ fontSize: 28, fontWeight: 800, color, lineHeight: 1 }}>{s.toFixed(0)}</span>
      <span style={{ fontSize: 10, color: 'var(--text-2)', marginTop: 2 }}>/ 100</span>
    </div>
  );
}

// ─── Metric bar ───────────────────────────────────────────────────────────────
function MetricBar({ label, value }) {
  const pct = Math.min(100, Math.max(0, Number(value ?? 0) || 0));
  const color = pct >= 70 ? 'var(--green)' : pct >= 40 ? 'var(--yellow)' : 'var(--red)';
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 13, color: 'var(--text-1)' }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color }}>{pct.toFixed(0)}%</span>
      </div>
      <div style={{ height: 7, background: 'var(--bg-4)', borderRadius: 'var(--r-full)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 'var(--r-full)', transition: 'width 0.6s ease' }} />
      </div>
    </div>
  );
}

function formatApiError(error) {
  const detail = error.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const path = Array.isArray(item.loc) ? item.loc.join('.') : '';
        return [path, item.msg].filter(Boolean).join(': ');
      })
      .filter(Boolean)
      .join(' | ') || 'Analysis failed. Please try again.';
  }
  if (detail && typeof detail === 'object') {
    return detail.msg || JSON.stringify(detail);
  }
  return detail || error.response?.data?.error || 'Analysis failed. Please try again.';
}

function normalizeAnalysisResponse(payload) {
  if (!payload || typeof payload !== 'object') return null;
  return payload.analysis && typeof payload.analysis === 'object'
    ? payload.analysis
    : payload;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

// ─── Mini VU meter for record tab ─────────────────────────────────────────────
function MiniVU({ analyser }) {
  const rafRef = useRef(null);
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!analyser) { setLevel(0); return; }
    const buf = new Uint8Array(analyser.frequencyBinCount);
    function draw() {
      analyser.getByteFrequencyData(buf);
      const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
      setLevel(Math.min(100, (avg / 255) * 200));
      rafRef.current = requestAnimationFrame(draw);
    }
    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [analyser]);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3, height: 40, padding: '0 8px', background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border-0)' }}>
      {Array.from({ length: 16 }).map((_, i) => {
        const threshold = (i / 16) * 100;
        const active = level > threshold;
        return (
          <div key={i} style={{
            flex: 1, borderRadius: 2,
            height: `${40 + (i / 16) * 60}%`,
            background: active ? 'var(--accent)' : 'var(--bg-4)',
            transition: 'background 0.05s',
          }} />
        );
      })}
      <span style={{ fontSize: 10, color: 'var(--text-3)', marginLeft: 6, whiteSpace: 'nowrap' }}>{level.toFixed(0)}%</span>
    </div>
  );
}

// ─── AnalysisPage ──────────────────────────────────────────────────────────────
export default function AnalysisPage() {
  const [tab, setTab] = useState('record');

  // Record tab
  const audioCtxRef = useRef(null);
  const streamRef = useRef(null);
  const analyserRef = useRef(null);
  const [analyser, setAnalyser] = useState(null);
  const [micActive, setMicActive] = useState(false);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);

  // Upload tab
  const [uploadFile, setUploadFile] = useState(null);
  const [dragging, setDragging] = useState(false);

  // Analysis
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  // Mic management
  const startMic = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const node = ctx.createAnalyser();
      node.fftSize = 256;
      node.smoothingTimeConstant = 0.8;
      src.connect(node);
      analyserRef.current = node;
      setAnalyser(node);
      setMicActive(true);
    } catch (e) {
      setError('Microphone access denied: ' + e.message);
    }
  }, []);

  const stopMic = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close();
    analyserRef.current = null;
    setAnalyser(null);
    setMicActive(false);
  }, []);

  function startRecording() {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current);
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => setRecordedBlob(new Blob(chunksRef.current, { type: 'audio/webm' }));
    mr.start(200);
    mediaRecorderRef.current = mr;
    setRecording(true);
    setRecordingTime(0);
    setRecordedBlob(null);
    setResult(null);
    timerRef.current = setInterval(() => setRecordingTime((t) => t + 1), 1000);
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
  }

  function formatTime(s) {
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  async function analyze(blob) {
    if (!blob) return;
    setAnalyzing(true);
    setError('');
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', blob, blob.name || 'recording.webm');
      const res = await uploadAudio(fd);
      const analysis = normalizeAnalysisResponse(res.data);
      if (res.data?.error) {
        setError(res.data.error);
      }
      setResult(analysis);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setAnalyzing(false);
    }
  }

  // Drag-drop handlers
  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('audio/')) setUploadFile(file);
  }

  function onDragOver(e) { e.preventDefault(); setDragging(true); }
  function onDragLeave() { setDragging(false); }

  function onFileInput(e) {
    const file = e.target.files?.[0];
    if (file) setUploadFile(file);
  }

  const metrics = result?.metrics && typeof result.metrics === 'object'
    ? result.metrics
    : result?.scores && typeof result.scores === 'object'
      ? result.scores
      : {
        clarity: result?.clarity_score,
        pace: result?.pace_score,
        energy: result?.energy_level,
        tone: result?.emotion_score,
        professionalism: result?.call_center_score,
      };
  const recommendations = asArray(
    result?.recommendations?.items
    || result?.recommendations
    || result?.conseils
  );

  const METRIC_KEYS = [
    { key: 'clarity', label: 'Clarity' },
    { key: 'clarte', label: 'Clarity' },
    { key: 'tone', label: 'Tone' },
    { key: 'ton', label: 'Tone' },
    { key: 'empathy', label: 'Empathy' },
    { key: 'empathie', label: 'Empathy' },
    { key: 'pace', label: 'Pace' },
    { key: 'rythme', label: 'Pace' },
    { key: 'energy', label: 'Energy' },
    { key: 'energie', label: 'Energy' },
    { key: 'professionalism', label: 'Professionalism' },
    { key: 'professionnalisme', label: 'Professionalism' },
  ];

  const shownMetrics = [];
  const seen = new Set();
  for (const { key, label } of METRIC_KEYS) {
    if (metrics[key] !== undefined && metrics[key] !== null && !seen.has(label)) {
      seen.add(label);
      const raw = metrics[key];
      shownMetrics.push({ label, value: raw <= 1 ? raw * 100 : raw });
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Mic size={20} color="var(--accent)" />
          <div>
            <h1 className="page-title">Voice Analysis</h1>
            <p className="page-subtitle">Record or upload audio to analyze your voice</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button className={`tab ${tab === 'record' ? 'active' : ''}`} onClick={() => setTab('record')}>
          Record &amp; Analyze
        </button>
        <button className={`tab ${tab === 'upload' ? 'active' : ''}`} onClick={() => setTab('upload')}>
          Upload File
        </button>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'var(--red-soft)', border: '1px solid rgba(244,63,94,0.2)', borderRadius: 'var(--r-md)', color: 'var(--red)', fontSize: 13, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Record Tab */}
      {tab === 'record' && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 14 }}>
            <MiniVU analyser={analyser} />
          </div>

          <div style={{ display: 'flex', gap: 10, marginBottom: 14, alignItems: 'center' }}>
            <button
              className={`btn ${micActive ? 'btn-danger' : 'btn-ghost'} btn-sm`}
              onClick={micActive ? stopMic : startMic}
            >
              {micActive ? <MicOff size={13} /> : <Mic size={13} />}
              {micActive ? 'Stop Mic' : 'Start Mic'}
            </button>

            {micActive && !recording && (
              <button className="btn btn-primary btn-sm" onClick={startRecording}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'currentColor', display: 'inline-block' }} />
                Record
              </button>
            )}

            {recording && (
              <button className="btn btn-danger btn-sm" onClick={stopRecording}>
                <Square size={13} /> Stop
              </button>
            )}

            {recording && (
              <span style={{ fontFamily: 'monospace', fontSize: 14, color: 'var(--red)', fontWeight: 600 }}>
                <span className="rec-dot" style={{ display: 'inline-block', marginRight: 6, verticalAlign: 'middle' }} />
                {formatTime(recordingTime)}
              </span>
            )}
          </div>

          {recordedBlob && !recording && (
            <div style={{ marginTop: 8 }}>
              {/* Preview waveform */}
              <div style={{
                height: 36, background: 'var(--bg-3)', borderRadius: 'var(--r-md)',
                display: 'flex', alignItems: 'center', padding: '0 10px', gap: 2, marginBottom: 12,
                border: '1px solid var(--border-0)',
              }}>
                {Array.from({ length: 50 }).map((_, i) => (
                  <div key={i} style={{
                    width: 3, height: `${15 + Math.abs(Math.sin(i * 0.7 + 0.5)) * 75}%`,
                    background: 'var(--accent)', borderRadius: 2, opacity: 0.65,
                  }} />
                ))}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 10 }}>
                Recording ready — {(recordedBlob.size / 1024).toFixed(0)} KB
              </div>
              <button
                className="btn btn-primary"
                onClick={() => analyze(recordedBlob)}
                disabled={analyzing}
              >
                {analyzing ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <BarChart3 size={15} />}
                {analyzing ? 'Analyzing…' : 'Analyze Voice'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Upload Tab */}
      {tab === 'upload' && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onClick={() => document.getElementById('audio-upload-input').click()}
          >
            <FileAudio size={32} className="dropzone-icon" style={{ display: 'block', margin: '0 auto 12px', opacity: 0.4 }} />
            {uploadFile ? (
              <p style={{ color: 'var(--text-0)', fontWeight: 500 }}>{uploadFile.name}</p>
            ) : (
              <>
                <p style={{ fontWeight: 500, color: 'var(--text-1)', marginBottom: 4 }}>Drop audio file here</p>
                <p>or click to browse — .wav, .mp3, .ogg supported</p>
              </>
            )}
            <input
              id="audio-upload-input"
              type="file"
              accept=".wav,.mp3,.ogg,audio/*"
              style={{ display: 'none' }}
              onChange={onFileInput}
            />
          </div>

          {uploadFile && (
            <div style={{ marginTop: 16 }}>
              <button
                className="btn btn-primary"
                onClick={() => analyze(uploadFile)}
                disabled={analyzing}
              >
                {analyzing ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <BarChart3 size={15} />}
                {analyzing ? 'Analyzing…' : 'Analyze Voice'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">Analysis Results</span>
          </div>

          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <ScoreRing score={result.overall_score ?? result.score} />

            <div style={{ flex: 1, minWidth: 220 }}>
              {shownMetrics.length > 0
                ? shownMetrics.map((m) => <MetricBar key={m.label} label={m.label} value={m.value} />)
                : <p style={{ color: 'var(--text-2)', fontSize: 13 }}>No metric data available.</p>
              }
            </div>
          </div>

          {/* Transcription */}
          {(result.transcription || result.transcript) && (
            <div style={{ marginTop: 16 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setTranscriptOpen((v) => !v)}
                style={{ marginBottom: 8 }}
              >
                {transcriptOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                Transcription
              </button>
              {transcriptOpen && (
                <div style={{
                  padding: '12px 16px',
                  background: 'var(--bg-3)',
                  borderRadius: 'var(--r-md)',
                  border: '1px solid var(--border-0)',
                  fontSize: 13,
                  color: 'var(--text-1)',
                  lineHeight: 1.7,
                  maxHeight: 200,
                  overflowY: 'auto',
                }}>
                  {result.transcription || result.transcript}
                </div>
              )}
            </div>
          )}

          {/* Recommendations */}
          {recommendations.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)', marginBottom: 10 }}>Recommendations</div>
              <ul style={{ paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {recommendations.map((rec, i) => (
                  <li key={i} style={{
                    display: 'flex', gap: 10, alignItems: 'flex-start',
                    fontSize: 13, color: 'var(--text-1)',
                    padding: '8px 12px',
                    background: 'var(--bg-3)',
                    borderRadius: 'var(--r-sm)',
                    border: '1px solid var(--border-0)',
                  }}>
                    <span style={{ color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>→</span>
                    <span>{typeof rec === 'string' ? rec : rec.text || rec.message || JSON.stringify(rec)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
