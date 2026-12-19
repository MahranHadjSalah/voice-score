import React, { useEffect, useState } from 'react';
import {
  Settings as SettingsIcon, FileText, FolderOpen, Languages,
  Save, RotateCcw, Cpu, Moon, Sun, Info,
} from 'lucide-react';
import { useAuth } from '../../App.jsx';
import { useTheme } from '../../shared/hooks/useTheme.js';
import { isTauriAvailable } from '../../shared/utils/tauriUtils.js';
import {
  loadSttConfig, saveSttConfig, DEFAULT_STT_CONFIG,
} from '../../shared/utils/sttConfig.js';

// Lazy Tauri dialog wrapper — works in browser dev mode as well.
async function pickFile(filters) {
  try {
    if (!isTauriAvailable()) return null;
    const mod = await import('@tauri-apps/plugin-dialog');
    const selected = await mod.open({
      multiple: false,
      directory: false,
      filters,
    });
    return typeof selected === 'string' ? selected : null;
  } catch (e) {
    console.warn('pickFile failed:', e);
    return null;
  }
}

export default function SettingsPage() {
  const { isOnline } = useAuth();
  const { theme, toggleTheme, isDark } = useTheme();

  const [stt, setStt] = useState(loadSttConfig);
  const [saved, setSaved] = useState(false);

  // Persist + notify the rest of the app (MixerPage subscribes to this event).
  useEffect(() => {
    saveSttConfig(stt);
    window.dispatchEvent(new Event('vm_stt_config_changed'));
  }, [stt]);

  function update(patch) {
    setStt((prev) => ({ ...prev, ...patch }));
    setSaved(true);
    window.clearTimeout(update._t);
    update._t = window.setTimeout(() => setSaved(false), 1400);
  }

  async function chooseWhisperPath() {
    const p = await pickFile([{ name: 'Whisper executable', extensions: ['exe'] }]);
    if (p) update({ whisperPath: p });
  }

  async function chooseModelPath() {
    const p = await pickFile([{ name: 'Whisper model', extensions: ['bin', 'gguf'] }]);
    if (p) update({ modelPath: p });
  }

  function resetDefaults() {
    setStt({ ...DEFAULT_STT_CONFIG });
  }

  return (
    <div className="page">
      <div className="mixer-hero">
        <div className="mixer-hero-left">
          <div className="mixer-hero-icon">
            <SettingsIcon size={20} />
          </div>
          <div>
            <h1 className="page-title">Settings</h1>
            <p className="page-subtitle">Local Whisper transcription, appearance and devices</p>
          </div>
          {saved && (
            <span className="badge badge-accent" style={{ marginLeft: 4 }}>
              <Save size={11} /> SAVED
            </span>
          )}
        </div>
      </div>

      <div className="settings-grid">
        {/* ─── Local Whisper STT ─── */}
        <section className="card card-elevated">
          <div className="card-header">
            <div className="card-title">
              <FileText size={15} style={{ marginRight: 8, color: 'var(--accent)', verticalAlign: '-3px' }} />
              Local Whisper Transcription
            </div>
            <span className={`badge ${isOnline ? 'badge-green' : 'badge-muted'}`}>
              {isOnline ? 'READY' : 'ONLINE ONLY'}
            </span>
          </div>

          <p className="text-muted text-sm" style={{ marginBottom: 18 }}>
            Configure the bundled <code className="mono">whisper-cli</code> binary, model file and
            language used when you click <strong>Start Local STT</strong> on the mixer page.
            Transcripts are streamed to the admin dashboard while you are signed in online.
          </p>

          <div className="form-group">
            <label className="form-label">Whisper executable</label>
            <div className="flex gap-2">
              <input
                className="form-input mono"
                value={stt.whisperPath}
                onChange={(e) => update({ whisperPath: e.target.value })}
                placeholder="(Bundled whisper-cli.exe)"
              />
              <button className="btn btn-ghost btn-sm" onClick={chooseWhisperPath} title="Choose file">
                <FolderOpen size={14} />
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Model file</label>
            <div className="flex gap-2">
              <input
                className="form-input mono"
                value={stt.modelPath}
                onChange={(e) => update({ modelPath: e.target.value })}
                placeholder="(Bundled ggml-base.bin)"
              />
              <button className="btn btn-ghost btn-sm" onClick={chooseModelPath} title="Choose file">
                <FolderOpen size={14} />
              </button>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">
                <Languages size={12} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                Language
              </label>
              <select
                className="form-input"
                value={stt.language}
                onChange={(e) => update({ language: e.target.value })}
              >
                <option value="auto">Auto-detect</option>
                <option value="en">English</option>
                <option value="fr">French</option>
                <option value="ar">Arabic</option>
                <option value="es">Spanish</option>
                <option value="de">German</option>
                <option value="it">Italian</option>
                <option value="pt">Portuguese</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Chunk length (seconds)</label>
              <input
                className="form-input mono"
                type="number"
                min="1"
                max="10"
                step="0.5"
                value={stt.chunkSeconds}
                onChange={(e) => update({ chunkSeconds: e.target.value })}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Overlap (seconds)</label>
              <input
                className="form-input mono"
                type="number"
                min="0"
                max="5"
                step="0.5"
                value={stt.overlapSeconds}
                onChange={(e) => update({ overlapSeconds: e.target.value })}
              />
              <span className="text-xs text-muted">Audio overlap between chunks to avoid cutting words</span>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: 8 }}>
            <label className="form-label">Initial prompt</label>
            <input
              className="form-input"
              type="text"
              value={stt.initialPrompt}
              onChange={(e) => update({ initialPrompt: e.target.value })}
              placeholder="e.g. customer support, billing, refund, account..."
            />
            <span className="text-xs text-muted">Domain vocabulary hint for Whisper — improves accuracy on specific terms</span>
          </div>

          <label className="toggle-wrap" style={{ marginTop: 4 }}>
            <span className="toggle">
              <input
                type="checkbox"
                checked={!!stt.translate}
                onChange={(e) => update({ translate: e.target.checked })}
              />
              <span className="toggle-track" />
              <span className="toggle-thumb" />
            </span>
            <span className="text-sm">Translate output to English</span>
          </label>

          <div className="flex gap-2" style={{ marginTop: 18 }}>
            <button className="btn btn-ghost btn-sm" onClick={resetDefaults}>
              <RotateCcw size={13} /> Reset to defaults
            </button>
          </div>
        </section>

        {/* ─── Appearance ─── */}
        <section className="card card-elevated">
          <div className="card-header">
            <div className="card-title">
              <Cpu size={15} style={{ marginRight: 8, color: 'var(--accent)', verticalAlign: '-3px' }} />
              Appearance
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-title">Theme</div>
              <div className="setting-row-sub">
                Switch between dark and light interface modes.
              </div>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              style={{ minWidth: 130, justifyContent: 'center' }}
            >
              {isDark
                ? <><Sun size={13} /> Light mode</>
                : <><Moon size={13} /> Dark mode</>}
            </button>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-title">Active theme</div>
              <div className="setting-row-sub">Current interface palette.</div>
            </div>
            <span className="badge badge-accent">{theme.toUpperCase()}</span>
          </div>
        </section>

        {/* ─── About ─── */}
        <section className="card card-elevated">
          <div className="card-header">
            <div className="card-title">
              <Info size={15} style={{ marginRight: 8, color: 'var(--accent)', verticalAlign: '-3px' }} />
              About
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-title">Voice Mixer Professional</div>
              <div className="setting-row-sub">Desktop companion for VoiceScore.</div>
            </div>
            <span className="badge badge-muted mono">v1.0.0</span>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-title">Connection</div>
              <div className="setting-row-sub">
                {isOnline
                  ? 'Signed in — transcripts and audio uploads are synced.'
                  : 'Offline mode — all processing is local.'}
              </div>
            </div>
            <span className={`badge ${isOnline ? 'badge-green' : 'badge-muted'}`}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
