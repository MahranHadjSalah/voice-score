// analysisHelpers.js
import React from 'react';
import {
  Mic,
  Clock,
  PauseCircle,
  AlertCircle,
  Music,
  Heart,
  TrendingUp,
  Volume2,
  Zap,
  Radio,
  Sigma,
  BarChart3,
  ArrowRight,
  Check
} from 'lucide-react';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalise the recommendations field from the API.
 * Old backend: array of {type, severity, title, description, action}
 * New backend: { items: [...], words: [...], stop_times: [...], all_emotions: {} }
 */
export function parseAnalysis(analysis) {
  if (!analysis) return { items: [], words: [], stopTimes: [], allEmotions: {} };

  const recs = analysis.recommendations;
  if (!recs) return { items: [], words: [], stopTimes: [], allEmotions: {} };

  if (Array.isArray(recs)) {
    return { items: recs, words: [], stopTimes: [], allEmotions: {} };
  }
  return {
    items:       recs.items       || [],
    words:       recs.words       || analysis.words       || [],
    stopTimes:   recs.stop_times  || analysis.stop_times  || [],
    allEmotions: recs.all_emotions || analysis.all_emotions || {},
  };
}

export const scoreColor = s =>
  s >= 70 ? '#22C55E' : s >= 45 ? '#F59E0B' : '#F43F5E';

export const scoreGradient = s =>
  s >= 70
    ? 'linear-gradient(135deg,#16a34a,#22C55E)'
    : s >= 45
    ? 'linear-gradient(135deg,#d97706,#F59E0B)'
    : 'linear-gradient(135deg,#e11d48,#F43F5E)';

export const sevColor = {
  high:   '#F43F5E',
  medium: '#F59E0B',
  low:    '#22C55E',
};

// Emotion display config — defined at module level so it's always in scope
const emotionConfig = {
  happy:     { icon: Heart, color: '#22C55E',  label: 'Happy' },
  sad:       { icon: Heart, color: '#6366F1',  label: 'Sad' },
  angry:     { icon: Zap,   color: '#F43F5E',  label: 'Angry' },
  calm:      { icon: Heart, color: '#8B5CF6',  label: 'Calm' },
  energetic: { icon: Zap,   color: '#F59E0B',  label: 'Energetic' },
  neutral:   { icon: Mic,   color: '#6B7280',  label: 'Neutral' },
};

// ─────────────────────────────────────────────────────────────────────────────
// Score circle widget
// ─────────────────────────────────────────────────────────────────────────────
export function ScoreCircle({ label, value }) {
  const pct = value ?? 0;
  const clr = scoreColor(pct);
  return (
    <div className="score-circle-wrap">
      <div
        className="score-circle"
        style={{ '--pct': `${pct}%`, '--clr': clr }}
      >
        <span>{pct?.toFixed(0)}%</span>
      </div>
      <div className="score-label">{label}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// All scores row
// ─────────────────────────────────────────────────────────────────────────────
export function ScoresRow({ a, isAdmin = false }) {
  const pairs = isAdmin
    ? [
        ['Overall',     a.overall_score,     TrendingUp],
        ['Clarity',     a.clarity_score,     Mic],
        ['Pace',        a.pace_score,        Clock],
        ['Emotion',     a.emotion_score,     Heart],
        ['Call Center', a.call_center_score, Radio],
      ]
    : [
        ['Overall',    a.overall_score,     TrendingUp],
        ['Clarity',    a.clarity_score,     Mic],
        ['Pace',       a.pace_score,        Clock],
        ['Emotion',    a.emotion_score,     Heart],
        ['Neutrality', a.neutrality_score,  Sigma],
        ['Call Center',a.call_center_score, Radio],
      ];

  return (
    <div className="scores-row">
      {pairs.map(([l, v]) => (
        <div key={l} className="score-circle-wrap">
          <div
            className="score-circle"
            style={{ '--pct': `${v || 0}%`, '--clr': scoreColor(v) }}
          >
            <span>{v?.toFixed(0)}%</span>
          </div>
          <div className="score-label">{l}</div>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Emotion probability bar chart
// ─────────────────────────────────────────────────────────────────────────────
export function EmotionBars({ allEmotions, dominant }) {
  if (!allEmotions || !Object.keys(allEmotions).length) return null;
  const entries = Object.entries(allEmotions).sort((a, b) => b[1] - a[1]);

  return (
    <div className="emotion-bars">
      <div className="emotion-bars-header">
        <h4 className="emotion-bars-title">Emotion Distribution</h4>
        {dominant && (
          <span className="emotion-dominant-badge">
            Dominant: {emotionConfig[dominant]?.label || dominant}
          </span>
        )}
      </div>
      {entries.map(([key, prob]) => {
        const pct   = Math.round(prob * 100);
        const isTop = key === dominant;
        const cfg   = emotionConfig[key] || { icon: Heart, color: '#6B7280', label: key };
        const Icon  = cfg.icon;

        return (
          <div key={key} className={`emotion-bar-row ${isTop ? 'dominant' : ''}`}>
            <span className="emotion-bar-label">
              <Icon size={14} />
              {cfg.label}
            </span>
            <div className="emotion-bar-track">
              <div
                className="emotion-bar-fill"
                style={{
                  width: `${pct}%`,
                  background: isTop ? cfg.color : 'var(--bg-5)',
                  opacity: isTop ? 1 : 0.35,
                }}
              />
            </div>
            <span className="emotion-bar-pct">{pct}%</span>
          </div>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Word timeline with hesitation highlighting
// ─────────────────────────────────────────────────────────────────────────────
export function WordTimeline({ words }) {
  if (!words || !words.length) return null;

  return (
    <div className="word-timeline">
      <div className="word-timeline-header">
        <h4 className="word-timeline-title">Word Timeline</h4>
        <div className="word-timeline-legend">
          <span className="legend-item">
            <span className="legend-dot normal" />
            Normal
          </span>
          <span className="legend-item">
            <span className="legend-dot hesitation" />
            Filler
          </span>
        </div>
      </div>
      <div className="word-timeline-content">
        {words.map((w, i) => (
          <span
            key={i}
            className={`word-chip ${w.is_hesitation ? 'hesitation' : ''}`}
            title={`${w.start}s – ${w.end}s (${w.duration?.toFixed(2)}s)`}
          >
            {w.word}
            {w.is_hesitation && <span className="word-chip-badge">!</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pause / stop times list
// ─────────────────────────────────────────────────────────────────────────────
export function StopTimes({ stopTimes }) {
  if (!stopTimes || !stopTimes.length) return null;

  return (
    <div className="stop-times">
      <h4 className="stop-times-title">
        <PauseCircle size={16} />
        Pauses Detected ({stopTimes.length})
      </h4>
      <div className="stop-times-grid">
        {stopTimes.map((s, i) => (
          <div key={i} className="stop-chip">
            <PauseCircle size={14} className="stop-chip-icon" />
            <div className="stop-chip-content">
              <span className="stop-chip-time">{s.start?.toFixed(1)}s – {s.end?.toFixed(1)}s</span>
              <span className="stop-chip-dur">({s.duration?.toFixed(1)}s)</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Recommendation card
// ─────────────────────────────────────────────────────────────────────────────
function RecommendationCard({ rec }) {
  const severityIcon = {
    high:   <Zap size={15} />,
    medium: <AlertCircle size={15} />,
    low:    <Check size={15} />,
  };

  return (
    <div className={`rec-card sev-${rec.severity}`}>
      <div className="rec-card-header">
        <div className="rec-card-icon" style={{ color: sevColor[rec.severity] }}>
          {severityIcon[rec.severity] || <AlertCircle size={15} />}
        </div>
        <div className="rec-card-title">{rec.title}</div>
        <span className={`rec-severity-badge severity-${rec.severity}`}>
          {rec.severity}
        </span>
      </div>
      <div className="rec-card-description">{rec.description}</div>
      {rec.action && rec.action !== 'No Action Required' && (
        <div className="rec-card-action">
          <ArrowRight size={13} />
          {rec.action}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DSP Config card
// ─────────────────────────────────────────────────────────────────────────────
function DSPConfigCard({ name, enabled, details }) {
  return (
    <div className={`dsp-card ${enabled ? 'enabled' : 'disabled'}`}>
      <div className="dsp-card-header">
        <span className="dsp-card-name">
          <Music size={13} />
          {name}
        </span>
        <span className={`dsp-card-status ${enabled ? 'enabled' : 'disabled'}`}>
          {enabled ? 'ON' : 'OFF'}
        </span>
      </div>
      {details && <div className="dsp-card-details">{details}</div>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Full analysis detail panel (used in History, Analyze, UserDetail)
// ─────────────────────────────────────────────────────────────────────────────
export function AnalysisDetail({ selected, isAdmin = false }) {
  if (!selected) return null;

  const { items, words, stopTimes, allEmotions } = parseAnalysis(selected);

  return (
    <div className="analysis-detail">

      {/* Scores */}
      <div className="analysis-section">
        <div className="analysis-section-header">
          <BarChart3 size={17} />
          <h3 className="analysis-section-title">Quality Scores</h3>
        </div>
        <ScoresRow a={selected} isAdmin={isAdmin} />
      </div>

      {/* Transcription */}
      {selected.transcription && (
        <div className="analysis-section">
          <div className="analysis-section-header">
            <Mic size={17} />
            <h3 className="analysis-section-title">Transcription</h3>
          </div>
          <div className="transcription-box">"{selected.transcription}"</div>
          <div className="speech-stats" style={{ marginTop: 12 }}>
            <div className="speech-stat">
              <span className="speech-stat-label">Words</span>
              <span className="speech-stat-value">{selected.word_count || 0}</span>
            </div>
            <div className="speech-stat">
              <span className="speech-stat-label">Rate</span>
              <span className="speech-stat-value">{Math.round(selected.speech_rate || 0)} wpm</span>
            </div>
            <div className="speech-stat">
              <span className="speech-stat-label">Pauses</span>
              <span className="speech-stat-value">{selected.pause_count || 0}</span>
            </div>
            <div className="speech-stat">
              <span className="speech-stat-label">Fillers</span>
              <span className="speech-stat-value">{selected.hesitation_count || 0}</span>
            </div>
          </div>
        </div>
      )}

      {/* Word Timeline */}
      {words.length > 0 && (
        <div className="analysis-section">
          <div className="analysis-section-header">
            <Clock size={17} />
            <h3 className="analysis-section-title">Word Timeline</h3>
          </div>
          <WordTimeline words={words} />
        </div>
      )}

      {/* Pauses */}
      {stopTimes.length > 0 && (
        <div className="analysis-section">
          <div className="analysis-section-header">
            <PauseCircle size={17} />
            <h3 className="analysis-section-title">Pauses</h3>
          </div>
          <StopTimes stopTimes={stopTimes} />
        </div>
      )}

      {/* Emotion */}
      {selected.emotion?.emotion && (
        <div className="analysis-section">
          <div className="analysis-section-header">
            <Heart size={17} />
            <h3 className="analysis-section-title">Emotion Analysis</h3>
          </div>
          <div className="emotion-summary">
            <div
              className="emotion-badge"
              style={{
                background: emotionConfig[selected.emotion.emotion_key]?.color || 'var(--accent)',
              }}
            >
              {selected.emotion.emotion}
            </div>
            <span className="emotion-confidence">
              {Math.round((selected.emotion.confidence || 0) * 100)}% confidence
            </span>
          </div>
          <EmotionBars allEmotions={allEmotions} dominant={selected.emotion?.emotion_key} />
        </div>
      )}

      {/* Recommendations */}
      <div className="analysis-section">
        <div className="analysis-section-header">
          <AlertCircle size={17} />
          <h3 className="analysis-section-title">Recommendations</h3>
        </div>
        {items.length === 0 && (
          <div className="empty-recommendations">
            <Check size={22} />
            <p>No recommendations — your speech quality is excellent!</p>
          </div>
        )}
        <div className="recommendations-list">
          {items.map((r, i) => (
            <RecommendationCard key={i} rec={r} />
          ))}
        </div>
      </div>

      {/* DSP Config */}
      {selected.dsp_config && (
        <div className="analysis-section">
          <div className="analysis-section-header">
            <Volume2 size={17} />
            <h3 className="analysis-section-title">DSP Configuration</h3>
          </div>
          <div className="dsp-grid">
            <DSPConfigCard
              name="EQ"
              enabled={selected.dsp_config.eq_enabled}
              details={`Low: ${selected.dsp_config.eq_low_gain > 0 ? '+' : ''}${selected.dsp_config.eq_low_gain}dB · Mid: ${selected.dsp_config.eq_mid_gain > 0 ? '+' : ''}${selected.dsp_config.eq_mid_gain}dB · High: ${selected.dsp_config.eq_high_gain > 0 ? '+' : ''}${selected.dsp_config.eq_high_gain}dB`}
            />
            <DSPConfigCard
              name="Compressor"
              enabled={selected.dsp_config.comp_enabled}
              details={`${selected.dsp_config.comp_threshold}dB threshold · ${selected.dsp_config.comp_ratio}:1 ratio`}
            />
            <DSPConfigCard
              name="De-esser"
              enabled={selected.dsp_config.deesser_enabled}
              details={`${selected.dsp_config.deesser_threshold}dB · ${selected.dsp_config.deesser_frequency_hz || 7000}Hz`}
            />
            <DSPConfigCard
              name="Limiter"
              enabled={selected.dsp_config.limiter_enabled}
              details={`${selected.dsp_config.limiter_threshold}dB threshold`}
            />
            <DSPConfigCard
              name="Output Gain"
              enabled={true}
              details={`${selected.dsp_config.output_gain > 0 ? '+' : ''}${selected.dsp_config.output_gain}dB`}
            />
          </div>
        </div>
      )}
    </div>
  );
}