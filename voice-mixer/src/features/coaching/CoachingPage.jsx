import React, { useState, useEffect } from 'react';
import { Trophy, Star, Zap, X, CheckCircle, ChevronRight, BookOpen, Mic, BarChart3 } from 'lucide-react';
import { getCoachingOverview, startCoachingExercise, completeCoachingExercise } from '../../shared/api/desktopApi.js';

const DIFFICULTY_COLORS = {
  easy: 'badge-green',
  medium: 'badge-yellow',
  hard: 'badge-red',
  facile: 'badge-green',
  moyen: 'badge-yellow',
  difficile: 'badge-red',
};

const FOCUS_ICONS = {
  clarity: Mic,
  clarte: Mic,
  tone: BarChart3,
  ton: BarChart3,
  pace: Zap,
  rythme: Zap,
  energy: Star,
  energie: Star,
};

function getFocusIcon(focus) {
  if (!focus) return BookOpen;
  return FOCUS_ICONS[String(focus).toLowerCase()] || BookOpen;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function getProgressState(exercise) {
  const progressData = exercise?.progress && typeof exercise.progress === 'object'
    ? exercise.progress
    : null;
  const status = progressData?.status || exercise?.status || '';
  const completedCount = progressData?.times_completed ?? exercise?.times_completed ?? 0;
  const bestScore = progressData?.best_score ?? exercise?.best_score ?? null;
  const numericProgress = typeof exercise?.progress === 'number'
    ? exercise.progress
    : exercise?.progression;
  const completed = Boolean(
    exercise?.completed
    || exercise?.termine
    || status === 'mastered'
    || completedCount > 0
  );
  const percent = completed
    ? 100
    : typeof numericProgress === 'number'
      ? numericProgress
      : status === 'in_progress'
        ? 50
        : 0;

  return {
    completed,
    percent: Math.max(0, Math.min(100, Number(percent) || 0)),
    bestScore,
    status,
  };
}

function ExerciseModal({ exercise, onClose, onComplete }) {
  const [completing, setCompleting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleComplete() {
    setCompleting(true);
    try {
      await completeCoachingExercise(exercise.id, { score: 80 });
      setDone(true);
      setTimeout(() => { onComplete(); onClose(); }, 1200);
    } catch {
      setCompleting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2 className="modal-title">{exercise.name || exercise.titre || exercise.title || 'Exercise'}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding: 6 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            {(exercise.difficulty || exercise.difficulte) && (
              <span className={`badge ${DIFFICULTY_COLORS[(exercise.difficulty || exercise.difficulte).toLowerCase()] || 'badge-muted'}`}>
                {exercise.difficulty || exercise.difficulte}
              </span>
            )}
            {(exercise.focus || exercise.focus_metric) && (
              <span className="badge badge-accent">{exercise.focus || exercise.focus_metric}</span>
            )}
            {exercise.xp_reward && (
              <span className="badge badge-yellow">+{exercise.xp_reward} XP</span>
            )}
          </div>

          {(exercise.description || exercise.instructions) && (
            <p style={{ fontSize: 14, color: 'var(--text-1)', lineHeight: 1.7, marginBottom: 16 }}>
              {exercise.description || exercise.instructions}
            </p>
          )}

          {asArray(exercise.steps || exercise.instructions).length > 0 && (
            <ol style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {asArray(exercise.steps || exercise.instructions).map((step, i) => (
                <li key={i} style={{ fontSize: 13, color: 'var(--text-1)', lineHeight: 1.6 }}>
                  {typeof step === 'string' ? step : step.text || step.description || JSON.stringify(step)}
                </li>
              ))}
            </ol>
          )}

          {asArray(exercise.tips || exercise.conseils).length > 0 && (
            <div style={{ marginTop: 14, padding: '12px 14px', background: 'var(--accent-soft)', borderRadius: 'var(--r-md)', border: '1px solid rgba(12,218,188,0.15)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', marginBottom: 6 }}>Tips</div>
              {asArray(exercise.tips || exercise.conseils).map((tip, i) => (
                <p key={i} style={{ fontSize: 12, color: 'var(--text-1)', lineHeight: 1.6 }}>
                  {typeof tip === 'string' ? tip : tip.text || JSON.stringify(tip)}
                </p>
              ))}
            </div>
          )}
        </div>

        {done ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--green)', fontWeight: 600, fontSize: 15 }}>
            <CheckCircle size={20} /> Exercise completed!
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={handleComplete} disabled={completing}>
              {completing ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <CheckCircle size={15} />}
              {completing ? 'Completing…' : 'Mark Complete'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CoachingPage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeExercise, setActiveExercise] = useState(null);
  const [startingId, setStartingId] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await getCoachingOverview();
      setOverview(res.data);
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to load coaching data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleStart(exercise) {
    setStartingId(exercise.id);
    try {
      await startCoachingExercise(exercise.id);
    } catch {
      // open modal anyway
    } finally {
      setStartingId(null);
      setActiveExercise(exercise);
    }
  }

  const exercises = asArray(overview?.exercises || overview?.exercices);
  const totalXp = overview?.summary?.total_xp || overview?.total_xp || overview?.xp || overview?.experience_points || 0;
  const completedCount = exercises.filter((e) => getProgressState(e).completed).length;

  return (
    <div className="page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Trophy size={20} color="var(--accent)" />
          <div>
            <h1 className="page-title">Voice Coaching</h1>
            <p className="page-subtitle">Exercises to improve your voice quality</p>
          </div>
        </div>
        <span className="badge badge-yellow" style={{ fontSize: 13, padding: '5px 14px' }}>
          <Star size={12} fill="currentColor" />
          {totalXp} XP
        </span>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'var(--red-soft)', border: '1px solid rgba(244,63,94,0.2)', borderRadius: 'var(--r-md)', color: 'var(--red)', fontSize: 13, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
          <span className="spinner" style={{ width: 32, height: 32 }} />
        </div>
      ) : exercises.length === 0 ? (
        <div className="empty-state">
          <Trophy size={40} style={{ margin: '0 auto 16px', opacity: 0.25, display: 'block' }} />
          <h3>No exercises available</h3>
          <p>Your administrator hasn't set up coaching exercises yet.</p>
        </div>
      ) : (
        <>
          {/* Overall progress bar */}
          <div style={{
            padding: '14px 18px',
            background: 'var(--bg-2)',
            border: '1px solid var(--border-0)',
            borderRadius: 'var(--r-lg)',
            marginBottom: 20,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--text-1)' }}>Overall Progress</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
                {completedCount} / {exercises.length} completed
              </span>
            </div>
            <div style={{ height: 8, background: 'var(--bg-4)', borderRadius: 'var(--r-full)', overflow: 'hidden' }}>
              <div style={{
                width: `${exercises.length ? (completedCount / exercises.length) * 100 : 0}%`,
                height: '100%', background: 'var(--accent)', borderRadius: 'var(--r-full)', transition: 'width 0.5s ease',
              }} />
            </div>
          </div>

          {/* Exercise grid */}
          <div className="grid-2">
            {exercises.map((ex) => {
              const FocusIcon = getFocusIcon(ex.focus || ex.focus_metric);
              const difficulty = ex.difficulty || ex.difficulte || '';
              const diffClass = DIFFICULTY_COLORS[String(difficulty).toLowerCase()] || 'badge-muted';
              const { completed, percent, bestScore } = getProgressState(ex);

              return (
                <div key={ex.id} style={{
                  background: 'var(--bg-2)',
                  border: `1px solid ${completed ? 'rgba(34,197,94,0.2)' : 'var(--border-0)'}`,
                  borderRadius: 'var(--r-lg)',
                  padding: 18,
                  display: 'flex', flexDirection: 'column', gap: 12,
                  transition: 'border-color 0.2s ease',
                }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: 'var(--r-md)', flexShrink: 0,
                      background: completed ? 'var(--green-soft)' : 'var(--accent-soft)',
                      border: `1px solid ${completed ? 'rgba(34,197,94,0.2)' : 'rgba(12,218,188,0.15)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {completed
                        ? <CheckCircle size={18} color="var(--green)" />
                        : <FocusIcon size={18} color="var(--accent)" />
                      }
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-0)', marginBottom: 4, lineHeight: 1.3 }}>
                        {ex.name || ex.titre || ex.title || 'Exercise'}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {difficulty && <span className={`badge ${diffClass}`}>{difficulty}</span>}
                        {(ex.focus || ex.focus_metric) && <span className="badge badge-muted">{String(ex.focus || ex.focus_metric)}</span>}
                        {bestScore !== null && bestScore !== undefined && <span className="badge badge-green">Best {Math.round(bestScore)}%</span>}
                      </div>
                    </div>
                    {ex.xp_reward && (
                      <span style={{ fontSize: 12, color: 'var(--yellow)', fontWeight: 600, flexShrink: 0 }}>+{ex.xp_reward} XP</span>
                    )}
                  </div>

                  {(ex.description || ex.instructions) && (
                    <p style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {ex.description || ex.instructions}
                    </p>
                  )}

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-3)' }}>Progress</span>
                      <span style={{ fontSize: 11, color: 'var(--text-2)' }}>{percent}%</span>
                    </div>
                    <div style={{ height: 5, background: 'var(--bg-4)', borderRadius: 'var(--r-full)', overflow: 'hidden' }}>
                      <div style={{
                        width: `${percent}%`, height: '100%',
                        background: completed ? 'var(--green)' : 'var(--accent)',
                        borderRadius: 'var(--r-full)', transition: 'width 0.4s ease',
                      }} />
                    </div>
                  </div>

                  {!completed ? (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleStart(ex)}
                      disabled={startingId === ex.id}
                      style={{ justifyContent: 'center' }}
                    >
                      {startingId === ex.id
                        ? <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                        : <ChevronRight size={14} />}
                      {startingId === ex.id ? 'Loading…' : 'Start Exercise'}
                    </button>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--green)', fontSize: 13, fontWeight: 500 }}>
                      <CheckCircle size={14} /> Completed
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {activeExercise && (
        <ExerciseModal
          exercise={activeExercise}
          onClose={() => setActiveExercise(null)}
          onComplete={load}
        />
      )}
    </div>
  );
}
