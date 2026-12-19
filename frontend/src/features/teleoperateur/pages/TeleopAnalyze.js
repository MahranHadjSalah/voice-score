import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  CheckCircle2,
  FileAudio,
  FolderOpen,
  Gauge,
  Mic2,
  PauseCircle,
  RefreshCw,
  Sparkles,
  UploadCloud,
  Waves,
  X,
} from 'lucide-react';
import { uploadAudio, getMyProfiles } from '../api/teleopApi';

const pct = (value) => (typeof value === 'number' ? `${value.toFixed(0)}%` : 'N/A');

function resultTone(score) {
  if (score >= 70) return 'good';
  if (score >= 45) return 'warn';
  return 'bad';
}

function TranscriptPreview({ result }) {
  const transcription = (result?.transcription || '').trim();
  if (!transcription) {
    return (
      <div className="teleop-analyze-empty">
        <FileAudio size={28} />
        <strong>No transcript returned</strong>
        <p>Try a clearer sample with audible speech.</p>
      </div>
    );
  }

  return (
    <div className="teleop-transcript-card">
      <span className="admin-section-label">Transcript</span>
      <p>"{transcription}"</p>
    </div>
  );
}

export default function UserAnalyze() {
  const [profiles, setProfiles] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState('');
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fileRef = useRef();
  const mediaRef = useRef();
  const chunksRef = useRef([]);

  useEffect(() => {
    getMyProfiles().then((response) => setProfiles(response.data)).catch(() => {});
  }, []);

  const resultScores = useMemo(() => {
    if (!result) return [];
    return [
      { name: 'Overall', value: Number(result.overall_score || 0) },
      { name: 'Clarity', value: Number(result.clarity_score || 0) },
      { name: 'Pace', value: Number(result.pace_score || 0) },
      { name: 'Emotion', value: Number(result.emotion_score || 0) },
      { name: 'Neutrality', value: Number(result.neutrality_score || 0) },
      { name: 'Call center', value: Number(result.call_center_score || 0) },
    ];
  }, [result]);

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) {
      setFile(dropped);
      setResult(null);
      setError('');
    }
  };

  const startRecording = async () => {
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => chunksRef.current.push(event.data);
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setFile(new File([blob], 'recording.webm', { type: 'audio/webm' }));
        setResult(null);
        stream.getTracks().forEach((track) => track.stop());
      };
      mediaRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone access denied. Please allow microphone permissions.');
    }
  };

  const stopRecording = () => {
    mediaRef.current?.stop();
    setRecording(false);
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (selectedProfile) fd.append('profile_id', selectedProfile);
      const response = await uploadAudio(fd);

      if (response.data.error) {
        setError(response.data.error);
        return;
      }

      const raw = response.data.analysis || {};
      const recs = raw.recommendations;
      const words = raw.words || (recs && !Array.isArray(recs) ? recs.words : null) || [];
      const stopTimes = raw.stop_times || (recs && !Array.isArray(recs) ? recs.stop_times : null) || [];
      const allEmotions = raw.all_emotions || (recs && !Array.isArray(recs) ? recs.all_emotions : null) || {};
      setResult({ ...raw, words, stop_times: stopTimes, all_emotions: allEmotions });
    } catch (err) {
      setError(err.response?.data?.detail || 'Analysis failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetFile = () => {
    setFile(null);
    setResult(null);
    setError('');
  };

  return (
    <div className="admin-page teleop-analyze-page">
      <section className="admin-dashboard-hero teleop-analyze-hero">
        <div className="admin-hero-content">
          <span className="admin-kicker">
            <Sparkles size={16} />
            Live scoring command
          </span>
          <h1>Capture a voice sample and turn it into coaching data.</h1>
          <p>
            Upload an audio file or record directly in the browser. The analysis engine
            scores clarity, pace, tone, pauses, fillers, and call-center quality.
          </p>
          <div className="admin-hero-actions">
            <button className="admin-btn admin-btn-primary" type="button" onClick={() => fileRef.current?.click()}>
              Browse audio
              <UploadCloud size={17} />
            </button>
            <button className="admin-btn admin-btn-secondary" type="button" onClick={recording ? stopRecording : startRecording}>
              {recording ? 'Stop recording' : 'Record now'}
              <Mic2 size={17} />
            </button>
          </div>
        </div>
        <div className="admin-hero-panel">
          <div className="admin-hero-panel-top">
            <Activity size={20} />
            <span>Analysis lane</span>
          </div>
          <strong>{result ? pct(result.overall_score) : file ? 'Ready' : 'Idle'}</strong>
          <p>{result ? 'latest analysis score' : file ? file.name : 'waiting for a sample'}</p>
        </div>
      </section>

      <section className="teleop-analyze-grid">
        <article className="admin-panel teleop-capture-panel">
          <div className="admin-panel-head">
            <div>
              <span className="admin-section-label">Voice sample</span>
              <h2>Capture workspace</h2>
            </div>
            {file && (
              <button className="admin-link-btn" type="button" onClick={resetFile}>
                <X size={15} />
                Remove
              </button>
            )}
          </div>

          {profiles.length > 0 && (
            <label className="teleop-profile-select">
              <span>Profile</span>
              <select value={selectedProfile} onChange={(event) => setSelectedProfile(event.target.value)}>
                <option value="">No profile</option>
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>{profile.name}</option>
                ))}
              </select>
            </label>
          )}

          <div
            className={`teleop-drop-lab ${dragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => !file && fileRef.current?.click()}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".mp3,.wav,.flac,.ogg,.m4a,.webm"
              style={{ display: 'none' }}
              onChange={(event) => {
                setFile(event.target.files[0]);
                setResult(null);
                setError('');
              }}
            />
            <div className="teleop-drop-orb">
              {file ? <FileAudio size={34} /> : <FolderOpen size={34} />}
            </div>
            {file ? (
              <>
                <strong>{file.name}</strong>
                <p>{(file.size / 1024 / 1024).toFixed(2)} MB ready for analysis</p>
              </>
            ) : (
              <>
                <strong>Drop audio here or browse</strong>
                <p>MP3, WAV, FLAC, OGG, M4A, WEBM · Max 50 MB</p>
              </>
            )}
          </div>

          <div className="teleop-record-row">
            <button className={`teleop-record-btn ${recording ? 'recording' : ''}`} type="button" onClick={recording ? stopRecording : startRecording}>
              <Mic2 size={18} />
              {recording ? 'Stop recording' : 'Record in browser'}
            </button>
            <button className="btn btn-primary" type="button" onClick={handleAnalyze} disabled={!file || loading}>
              {loading ? <RefreshCw size={16} className="spin-anim" /> : <Gauge size={16} />}
              {loading ? 'Analyzing...' : 'Analyze voice'}
            </button>
          </div>

          {recording && <div className="teleop-recording-note">Recording is active. Speak naturally, then stop to attach the sample.</div>}
          {error && <div className="form-error">{error}</div>}
        </article>

        <aside className="admin-panel teleop-process-panel">
          <span className="admin-section-label">Scoring pipeline</span>
          <h2>What happens next</h2>
          <div className="teleop-process-list">
            {[
              ['Load audio', 'Prepare your sample for transcription.', FileAudio],
              ['Transcribe words', 'Extract speech and timing signals.', Waves],
              ['Detect pauses', 'Measure silence and delivery flow.', PauseCircle],
              ['Score quality', 'Generate voice and support metrics.', Gauge],
              ['Create coaching notes', 'Turn findings into next steps.', CheckCircle2],
            ].map(([title, detail, Icon], index) => (
              <div key={title} className={`teleop-process-step ${loading ? 'active' : ''}`}>
                <span>{index + 1}</span>
                <Icon size={18} />
                <div>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </section>

      {loading && (
        <section className="admin-panel teleop-analyzing-panel">
          <div className="teleop-analyzing-orb">
            <Mic2 size={34} />
          </div>
          <h2>Analyzing your voice...</h2>
          <p>This may take 30-60 seconds on the first run while Whisper loads.</p>
          <div className="teleop-analyzing-bar"><span /></div>
        </section>
      )}

      {result && !loading && (
        <section className="admin-panel teleop-result-panel">
          <div className="teleop-result-head">
            <div>
              <span className="admin-section-label">Analysis result</span>
              <h2>{file?.name || 'Voice sample'}</h2>
              <p>AI score breakdown and transcript summary.</p>
            </div>
            <span className={`teleop-score-chip ${resultTone(result.overall_score)}`}>
              {pct(result.overall_score)}
            </span>
          </div>

          <div className="teleop-result-grid">
            <div className="teleop-detail-chart">
              <div className="admin-panel-head compact">
                <div>
                  <span className="admin-section-label">Score bars</span>
                  <h2>Quality breakdown</h2>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={resultScores} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#d8e5f5" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#62748c', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#62748c', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#1769e8" radius={[10, 10, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="teleop-detail-chart">
              <div className="admin-panel-head compact">
                <div>
                  <span className="admin-section-label">Voice shape</span>
                  <h2>Radar profile</h2>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={250}>
                <RadarChart data={resultScores.map((item) => ({ metric: item.name, value: item.value }))}>
                  <PolarGrid stroke="#d8e5f5" />
                  <PolarAngleAxis dataKey="metric" tick={{ fill: '#62748c', fontSize: 10 }} />
                  <Radar dataKey="value" stroke="#1769e8" fill="#1769e8" fillOpacity={0.22} strokeWidth={3} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="teleop-detail-metrics">
            <span>Words <strong>{result.word_count ?? 0}</strong></span>
            <span>Rate <strong>{Math.round(result.speech_rate || 0)} wpm</strong></span>
            <span>Pauses <strong>{result.pause_count ?? 0}</strong></span>
            <span>Fillers <strong>{result.hesitation_count ?? 0}</strong></span>
          </div>

          <TranscriptPreview result={result} />
        </section>
      )}
    </div>
  );
}
