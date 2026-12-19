import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Loader, RefreshCw, Save, ShieldAlert } from 'lucide-react';
import { getPublicUserAgentPrompt, updatePublicUserAgentPrompt } from '../api/adminApi';

const PROMPT_TEMPLATE = `You are the public user AI agent for VoiceScore.

Your function:
- Help normal users who enter the public /agent page without login or registration.
- Explain the product clearly and answer questions using only the configured knowledge and admin instructions.
- Keep replies practical, concise, friendly, and in English unless the user asks for another language.

Product scope:
- VoiceScore provides voice intelligence, AI support, and teleoperator marketplace services.
- B2B business clients use accounts for operator browsing and direct messages.
- Normal users can talk with this public AI agent without an account.

Forbidden:
- Do not pretend to be a human teleoperator.
- Do not promise prices, contracts, legal terms, or account changes unless they are present in knowledge.
- Do not answer outside the product/support scope. Politely redirect or offer escalation.`;

export default function AdminAgentPrompt() {
  const [prompt, setPrompt] = useState('');
  const [savedPrompt, setSavedPrompt] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const changed = prompt !== savedPrompt;
  const charCount = prompt.length;
  const updatedLabel = useMemo(
    () => (updatedAt ? new Date(updatedAt).toLocaleString() : 'Not saved yet'),
    [updatedAt]
  );

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getPublicUserAgentPrompt();
      setPrompt(res.data.prompt || '');
      setSavedPrompt(res.data.prompt || '');
      setUpdatedAt(res.data.updated_at || null);
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load the public agent prompt.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (event) => {
    event.preventDefault();
    const value = prompt.trim();
    if (!value || saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await updatePublicUserAgentPrompt(value);
      setPrompt(res.data.prompt || value);
      setSavedPrompt(res.data.prompt || value);
      setUpdatedAt(res.data.updated_at || null);
      setSuccess('Public user agent prompt saved.');
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to save the prompt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Public Agent Prompt</h1>
          <p className="page-subtitle">
            Configure only the no-login user agent at <code>/agent</code>. Company, manager, and teleoperator agents are not changed here.
          </p>
        </div>
        <button className="btn btn-ghost" type="button" onClick={load} disabled={loading || saving}>
          <RefreshCw size={14} className={loading ? 'spin-anim' : ''} />
          Refresh
        </button>
      </div>

      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-value">/agent</div>
          <div className="stat-label">Target route</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{charCount}</div>
          <div className="stat-label">Characters</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{changed ? 'Draft' : 'Saved'}</div>
          <div className="stat-label">State</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ fontSize: 14 }}>{updatedLabel}</div>
          <div className="stat-label">Last update</div>
        </div>
      </div>

      <form className="card" style={{ padding: 24 }} onSubmit={handleSave}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="header-icon-wrap">
              <Bot size={22} className="text-primary" />
            </div>
            <div>
              <h2 className="card-title" style={{ margin: 0 }}>Normal User Agent Instructions</h2>
              <p className="text-muted small" style={{ margin: '4px 0 0' }}>
                Tell the public agent its function, product scope, forbidden topics, tone, and escalation rules.
              </p>
            </div>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => setPrompt(PROMPT_TEMPLATE)}
            disabled={loading || saving}
          >
            Use template
          </button>
        </div>

        {loading ? (
          <div className="loading-state" style={{ minHeight: 260 }}>
            <Loader size={24} className="spin-anim" />
          </div>
        ) : (
          <>
            <div className="alert" style={{ border: '1px solid var(--border-1)', background: 'var(--bg-2)', marginBottom: 16 }}>
              <ShieldAlert size={18} />
              <div>
                <strong>Scope guard</strong>
                <p className="text-muted small" style={{ margin: '4px 0 0' }}>
                  This prompt is injected only into the public user agent. Knowledge Base retrieval still supplies factual product knowledge.
                </p>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Prompt</label>
              <textarea
                className="form-input"
                rows={20}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Define what this public user agent does, what product it supports, and what it must not say..."
                style={{ resize: 'vertical', lineHeight: 1.55, fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace' }}
              />
            </div>

            {error ? <div className="alert alert-error" style={{ marginTop: 14 }}>{error}</div> : null}
            {success ? <div className="alert alert-success" style={{ marginTop: 14 }}>{success}</div> : null}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => setPrompt(savedPrompt)}
                disabled={!changed || saving}
              >
                Reset
              </button>
              <button className="btn btn-primary" type="submit" disabled={!prompt.trim() || !changed || saving}>
                {saving ? <Loader size={16} className="spin-anim" /> : <Save size={16} />}
                Save prompt
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
