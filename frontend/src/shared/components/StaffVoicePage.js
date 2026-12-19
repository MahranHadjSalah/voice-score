/**
 * StaffVoicePage.js — shared voice analysis page for Admin and Manager portals.
 *
 * Props:
 *   uploadFn  — (FormData) => Promise  e.g. staffUploadAudio from adminApi / managerApi
 *   listFn    — ()         => Promise  e.g. getStaffAnalyses
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AnalysisDetail, scoreColor } from './analysisHelpers';

// ── Transcript viewer (same logic as user portal) ─────────────────────────────

function TranscriptViewer({ result, audioFile }) {
  const words      = result.words      || result.recommendations?.words      || [];
  const stopTimes  = result.stop_times || result.recommendations?.stop_times || [];
  const hasWords   = words.length > 0;

  const [copied, setCopied]         = useState(false);
  const [viewMode, setViewMode]     = useState(hasWords ? 'rich' : 'plain');
  const [currentTime, setCurrentTime] = useState(null);
  const [filter, setFilter]         = useState('all');
  const audioRef = useRef(null);

  useEffect(() => {
    if (!audioFile || !audioRef.current) return;
    const url = URL.createObjectURL(audioFile);
    audioRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [audioFile]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setCurrentTime(el.currentTime);
    el.addEventListener('timeupdate', onTime);
    return () => el.removeEventListener('timeupdate', onTime);
  }, []);

  const copy = useCallback(() => {
    navigator.clipboard.writeText(result.transcription || '').then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [result.transcription]);

  const seekTo = useCallback((t) => {
    if (audioRef.current) {
      audioRef.current.currentTime = t;
      audioRef.current.play().catch(() => {});
    }
  }, []);

  const isActive = (w) =>
    currentTime !== null && currentTime >= w.start && currentTime <= w.end;

  const buildTimeline = () => {
    const tl = [];
    words.forEach((w, i) => {
      const prevEnd = i === 0 ? 0 : words[i - 1].end;
      const gap = w.start - prevEnd;
      if (gap >= 0.3) tl.push({ type: 'pause', start: prevEnd, end: w.start, duration: gap });
      tl.push({ type: 'word', ...w });
    });
    return tl;
  };

  const timeline = buildTimeline();
  const filteredTimeline =
    filter === 'hesitations' ? timeline.filter(t => t.type === 'pause' || t.is_hesitation)
    : filter === 'pauses'    ? timeline.filter(t => t.type === 'pause')
    : timeline;

  const hesitationWords = words.filter(w => w.is_hesitation);
  const totalPauseTime  = stopTimes.reduce((s, p) => s + p.duration, 0);
  const transcription   = (result.transcription || '').trim();

  if (!transcription) {
    return (
      <div className="transcript-empty">
        <div style={{ fontSize: 40, marginBottom: 8 }}>📝</div>
        <p className="text-muted">No speech detected in this recording.</p>
      </div>
    );
  }

  return (
    <div className="transcript-viewer">
      <div className="transcript-stats-bar">
        {[
          { val: result.word_count ?? words.length, lbl: 'words',   cls: '' },
          { val: hesitationWords.length,             lbl: 'fillers', cls: 'ts-hes' },
          { val: stopTimes.length,                   lbl: 'pauses',  cls: 'ts-pause' },
          { val: `${Math.round(result.speech_rate ?? 0)}`, lbl: 'wpm', cls: '' },
          hasWords ? { val: `${totalPauseTime.toFixed(1)}s`, lbl: 'silence', cls: '' } : null,
        ].filter(Boolean).map((s, i, arr) => (
          <React.Fragment key={s.lbl}>
            <div className="ts-stat">
              <span className="ts-stat-val">{s.val}</span>
              <span className={`ts-stat-label ${s.cls}`}>{s.lbl}</span>
            </div>
            {i < arr.length - 1 && <div className="ts-stat-sep" />}
          </React.Fragment>
        ))}
      </div>

      <div className="transcript-controls">
        <div className="transcript-view-toggle">
          {hasWords && (
            <button className={`tv-btn ${viewMode === 'rich' ? 'active' : ''}`}
              onClick={() => setViewMode('rich')}>
              🔍 Word-by-word
            </button>
          )}
          <button className={`tv-btn ${viewMode === 'plain' ? 'active' : ''}`}
            onClick={() => setViewMode('plain')}>
            📄 Plain text
          </button>
        </div>
        {viewMode === 'rich' && hasWords && (
          <div className="transcript-filter">
            <span className="filter-label">Show:</span>
            {[['all','All'], ['hesitations','⚠️ Fillers'], ['pauses','⏸ Pauses']].map(([val, lbl]) => (
              <button key={val}
                className={`filter-btn ${filter === val ? 'active' : ''}`}
                onClick={() => setFilter(val)}>
                {lbl}
              </button>
            ))}
          </div>
        )}
        <button className={`copy-btn ${copied ? 'copied' : ''}`} onClick={copy}>
          {copied ? '✓ Copied!' : '📋 Copy text'}
        </button>
      </div>

      {audioFile && (
        <div className="transcript-audio-player">
          <span className="tap-label">▶ Audio</span>
          <audio ref={audioRef} controls style={{ flex: 1, height: 36 }} />
        </div>
      )}

      {viewMode === 'rich' && hasWords && (
        <div className="transcript-legend">
          <span className="legend-item"><span className="legend-chip lc-word">word</span> Normal</span>
          <span className="legend-item"><span className="legend-chip lc-hes">um</span> Filler</span>
          <span className="legend-item"><span className="legend-chip lc-pause">⏸ 0.4s</span> Pause</span>
        </div>
      )}

      <div className="transcript-body">
        {viewMode === 'plain' && (
          <div className="plain-text-block">
            <p style={{ lineHeight: 1.9, margin: 0 }}>{transcription}</p>
          </div>
        )}
        {viewMode === 'rich' && hasWords && (
          <div className="rich-text-block">
            {filteredTimeline.map((item, i) => {
              if (item.type === 'pause') {
                return (
                  <span key={`p-${i}`} className="pause-marker"
                    title={`Pause ${item.start.toFixed(2)}s – ${item.end.toFixed(2)}s`}
                    onClick={() => seekTo(item.start)}>
                    ⏸ {item.duration.toFixed(1)}s
                  </span>
                );
              }
              const active = isActive(item);
              return (
                <React.Fragment key={`w-${i}`}>
                  <span
                    className={['tw', item.is_hesitation ? 'tw-hes' : '', active ? 'tw-active' : ''].filter(Boolean).join(' ')}
                    title={`${item.start.toFixed(2)}s – ${item.end.toFixed(2)}s`}
                    onClick={() => seekTo(item.start)}>
                    {item.word.trim()}
                  </span>
                  {' '}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {hesitationWords.length > 0 && viewMode === 'rich' && filter !== 'pauses' && (
        <div className="hesitation-list">
          <div className="hes-list-title">
            ⚠️ {hesitationWords.length} filler {hesitationWords.length === 1 ? 'word' : 'words'} detected
          </div>
          <div className="hes-list-chips">
            {hesitationWords.map((w, i) => (
              <button key={i} className="hes-chip"
                title={`Seek to ${w.start.toFixed(2)}s`}
                onClick={() => seekTo(w.start)}>
                <span className="hes-chip-word">"{w.word}"</span>
                <span className="hes-chip-time">@ {w.start.toFixed(1)}s</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── History row ───────────────────────────────────────────────────────────────

function HistoryRow({ item, onSelect }) {
  const score = item.overall_score;
  return (
    <tr className="clickable-row" onClick={() => onSelect(item)}>
      <td>
        <div className="user-cell">
          <div className="user-avatar admin-av" style={{ fontSize: 16 }}>🎙</div>
          <div>
            <span>{item.filename || 'Recording'}</span>
            <div className="text-muted small">
              {item.analyzed_at ? new Date(item.analyzed_at).toLocaleString() : '—'}
            </div>
          </div>
        </div>
      </td>
      <td>
        <span className="tag" style={{ background: scoreColor(score), color: '#fff', fontWeight: 700 }}>
          {score?.toFixed(0) ?? '—'}%
        </span>
      </td>
      <td className="text-muted">{item.emotion?.emotion || '—'}</td>
      <td className="text-muted">{item.word_count ?? '—'}</td>
      <td className="text-muted">
        {item.speech_rate ? `${Math.round(item.speech_rate)} wpm` : '—'}
      </td>
    </tr>
  );
}

// ── Main exported component ───────────────────────────────────────────────────

export default function StaffVoicePage({ uploadFn, listFn }) {
  const [dragging, setDragging]   = useState(false);
  const [file, setFile]           = useState(null);
  const [recording, setRecording] = useState(false);
  const [result, setResult]       = useState(null);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const [activeTab, setActiveTab] = useState('transcript');

  const [history, setHistory]           = useState([]);
  const [histLoading, setHistLoading]   = useState(false);
  const [selectedHist, setSelectedHist] = useState(null);
  const [mainTab, setMainTab]           = useState('upload');  // 'upload' | 'history'

  const fileRef   = useRef();
  const mediaRef  = useRef();
  const chunksRef = useRef([]);

  const loadHistory = useCallback(() => {
    setHistLoading(true);
    listFn().then(r => setHistory(r.data)).catch(() => {}).finally(() => setHistLoading(false));
  }, [listFn]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) { setFile(f); setResult(null); }
  };

  const startRecording = async () => {
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = e => chunksRef.current.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setFile(new File([blob], 'recording.webm', { type: 'audio/webm' }));
        stream.getTracks().forEach(t => t.stop());
      };
      mediaRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setError('Microphone access denied.');
    }
  };

  const stopRecording = () => { mediaRef.current?.stop(); setRecording(false); };

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true); setError(''); setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await uploadFn(fd);

      if (res.data.error) { setError(res.data.error); return; }

      const raw = res.data.analysis || {};
      const recs = raw.recommendations;
      const words      = raw.words      || (recs && !Array.isArray(recs) ? recs.words      : null) || [];
      const stopTimes  = raw.stop_times || (recs && !Array.isArray(recs) ? recs.stop_times : null) || [];
      const allEmotions = raw.all_emotions || (recs && !Array.isArray(recs) ? recs.all_emotions : null) || {};

      setResult({ ...raw, words, stop_times: stopTimes, all_emotions: allEmotions });
      setActiveTab('transcript');
      loadHistory();
    } catch (e) {
      setError(e.response?.data?.detail || 'Analysis failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetFile = (e) => {
    e.stopPropagation();
    setFile(null); setResult(null); setError('');
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Voice Analysis</h1>
          <p className="page-subtitle">Upload or record audio for AI-powered voice scoring</p>
        </div>
      </div>

      {/* ── Main tab bar ── */}
      <div className="rag-tabs" style={{ marginBottom: 20, background: 'var(--bg-2)', borderRadius: 12, padding: '6px 8px', border: '1px solid var(--border-1)' }}>
        <button className={`rag-tab ${mainTab === 'upload' ? 'active' : ''}`}
          onClick={() => setMainTab('upload')}>
          🎙 New Analysis
        </button>
        <button className={`rag-tab ${mainTab === 'history' ? 'active' : ''}`}
          onClick={() => { setMainTab('history'); loadHistory(); }}>
          📋 My History ({history.length})
        </button>
      </div>

      {/* ── Upload tab ── */}
      {mainTab === 'upload' && (
        <div className="analyze-layout">

          {/* Upload panel */}
          <div className="card upload-card">
            <div className="card-header">
              <h2 className="card-title">Voice Sample</h2>
            </div>

            <div
              className={`drop-zone ${dragging ? 'drag-over' : ''} ${file ? 'has-file' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => !file && fileRef.current.click()}
            >
              <input ref={fileRef} type="file"
                accept=".mp3,.wav,.flac,.ogg,.m4a,.webm"
                style={{ display: 'none' }}
                onChange={e => { setFile(e.target.files[0]); setResult(null); }} />
              {file ? (
                <>
                  <div style={{ fontSize: 32 }}>🎵</div>
                  <div className="drop-filename">{file.name}</div>
                  <div className="text-muted small">{(file.size / 1024 / 1024).toFixed(2)} MB</div>
                  <button className="btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={resetFile}>
                    ✕ Remove
                  </button>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 40 }}>📂</div>
                  <div>Drop audio file here or click to browse</div>
                  <div className="text-muted small">MP3, WAV, FLAC, OGG, M4A · Max 50 MB</div>
                </>
              )}
            </div>

            <div className="or-divider"><span>OR</span></div>

            <button className={`record-btn ${recording ? 'recording' : ''}`}
              onClick={recording ? stopRecording : startRecording}>
              {recording ? '⏹ Stop Recording' : '🎙️ Record Now'}
            </button>
            {recording && (
              <div className="recording-indicator">
                <span className="rec-dot" /> Recording in progress...
              </div>
            )}

            {error && <div className="form-error">{error}</div>}

            <button className="btn btn-primary w-full mt-16"
              onClick={handleAnalyze} disabled={!file || loading}>
              {loading ? '⏳ Analyzing...' : '🔍 Analyze Voice'}
            </button>
          </div>

          {/* Loading */}
          {loading && (
            <div className="card">
              <div className="analyzing-state">
                <div className="analyzing-spinner">🎙️</div>
                <h3>Analyzing your voice...</h3>
                <p className="text-muted">This may take 30–60 seconds on first run</p>
                <div className="analysis-steps">
                  <div className="step active">🎵 Loading audio</div>
                  <div className="step active">📝 Transcribing words</div>
                  <div className="step active">⏱ Detecting pauses</div>
                  <div className="step active">😊 Analysing emotion</div>
                  <div className="step active">💡 Generating advice</div>
                </div>
              </div>
            </div>
          )}

          {/* Results */}
          {result && !loading && (
            <div className="card results-card">
              <div className="results-header">
                <div>
                  <h2 className="card-title">Results</h2>
                  <span className="text-muted small">{file?.name}</span>
                </div>
                <div className="overall-pill"
                  style={{ background: scoreColor(result.overall_score) }}>
                  {result.overall_score?.toFixed(0)}%
                </div>
              </div>

              <div className="result-tab-bar">
                <button className={`result-tab ${activeTab === 'transcript' ? 'active' : ''}`}
                  onClick={() => setActiveTab('transcript')}>
                  📝 Transcript
                </button>
                <button className={`result-tab ${activeTab === 'analysis' ? 'active' : ''}`}
                  onClick={() => setActiveTab('analysis')}>
                  📊 Full Analysis
                </button>
              </div>

              <div className="result-tab-content">
                {activeTab === 'transcript' && <TranscriptViewer result={result} audioFile={file} />}
                {activeTab === 'analysis'   && <AnalysisDetail selected={result} />}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── History tab ── */}
      {mainTab === 'history' && (
        <div>
          {selectedHist ? (
            <div className="card results-card">
              <div className="results-header">
                <div>
                  <button className="btn-link" onClick={() => setSelectedHist(null)}
                    style={{ marginBottom: 8, fontSize: 13 }}>
                    ← Back to list
                  </button>
                  <h2 className="card-title">{selectedHist.filename || 'Recording'}</h2>
                  <span className="text-muted small">
                    {selectedHist.analyzed_at ? new Date(selectedHist.analyzed_at).toLocaleString() : ''}
                  </span>
                </div>
                <div className="overall-pill"
                  style={{ background: scoreColor(selectedHist.overall_score) }}>
                  {selectedHist.overall_score?.toFixed(0)}%
                </div>
              </div>

              <div className="result-tab-bar">
                <button className={`result-tab ${activeTab === 'transcript' ? 'active' : ''}`}
                  onClick={() => setActiveTab('transcript')}>
                  📝 Transcript
                </button>
                <button className={`result-tab ${activeTab === 'analysis' ? 'active' : ''}`}
                  onClick={() => setActiveTab('analysis')}>
                  📊 Full Analysis
                </button>
              </div>

              <div className="result-tab-content">
                {activeTab === 'transcript' && <TranscriptViewer result={selectedHist} audioFile={null} />}
                {activeTab === 'analysis'   && <AnalysisDetail selected={selectedHist} />}
              </div>
            </div>
          ) : (
            <div className="card">
              {histLoading ? (
                <div className="text-muted" style={{ padding: 24 }}>Loading history...</div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Score</th>
                      <th>Emotion</th>
                      <th>Words</th>
                      <th>Speed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(item => (
                      <HistoryRow key={item.id} item={item} onSelect={(it) => { setSelectedHist(it); setActiveTab('transcript'); }} />
                    ))}
                    {!history.length && (
                      <tr><td colSpan={5} className="empty-row">No analyses yet — upload a file to get started</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
