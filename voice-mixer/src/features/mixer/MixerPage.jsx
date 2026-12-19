import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sliders, Mic, MicOff, Play, Pause, Square, Music, Upload,
  Circle, Send, FileText, FolderOpen, Trash2, Languages, Settings,
  Volume2, Save, RefreshCw, HelpCircle, Check, Award
} from 'lucide-react';
import { useAuth, useDesktopSession } from '../../App.jsx';
import { uploadAudio, vmStatusUpdate, vmTranscriptChunk } from '../../shared/api/desktopApi.js';
import { isTauriAvailable } from '../../shared/utils/tauriUtils.js';
import { loadSttConfig, saveSttConfig, DEFAULT_STT_CONFIG } from '../../shared/utils/sttConfig.js';

// Safe Tauri API wrappers with fallbacks for browser mode
const tauriApis = {
  open: async () => null,
  save: async () => null,
  invoke: async (cmd, args) => {
    console.warn(`[Browser Mode] invoke("${cmd}") called but Tauri not available`);
    return null;
  },
  listen: async () => () => {},
};

// Initialize Tauri APIs if available
(async () => {
  try {
    if (isTauriAvailable()) {
      const dialog = await import('@tauri-apps/plugin-dialog');
      const { invoke } = await import('@tauri-apps/api/core');
      const event = await import('@tauri-apps/api/event');
      tauriApis.open = dialog.open;
      tauriApis.save = dialog.save;
      tauriApis.invoke = invoke;
      tauriApis.listen = event.listen;
      console.log('✅ Tauri APIs loaded');
    } else {
      console.log('ℹ️ Running in browser mode - Tauri APIs not available');
    }
  } catch (err) {
    console.warn('⚠️ Tauri APIs failed to load, using browser fallbacks', err);
  }
})();

// Shorthand helpers
const invoke = (cmd, args) => tauriApis.invoke(cmd, args);
const open = (opts) => tauriApis.open(opts);
const save = (opts) => tauriApis.save(opts);
const listen = (event, handler) => tauriApis.listen(event, handler);

// ─── VU Meter ─────────────────────────────────────────────────────────────────
function VUMeter({ analyser }) {
  const rafRef = useRef(null);
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!analyser) { setLevel(0); return; }
    const buf = new Uint8Array(analyser.frequencyBinCount);

    function draw() {
      analyser.getByteFrequencyData(buf);
      const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
      setLevel(Math.min(100, (avg / 255) * 100 * 2.5));
      rafRef.current = requestAnimationFrame(draw);
    }

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [analyser]);

  const bars = 20;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 3,
        height: 70,
        padding: '8px 12px',
        background: 'var(--bg-3)',
        borderRadius: 'var(--r-md)',
        border: '1px solid var(--border-0)',
      }}>
        {Array.from({ length: bars }).map((_, i) => {
          const threshold = (i / bars) * 100;
          const active = level > threshold;
          const color = i > bars * 0.8 ? 'var(--red)' : i > bars * 0.6 ? 'var(--yellow)' : 'var(--accent)';
          return (
            <div
              key={i}
              style={{
                flex: 1,
                borderRadius: '2px 2px 0 0',
                height: `${30 + (i / bars) * 70}%`,
                background: active ? color : 'var(--bg-4)',
                transition: 'background 0.05s ease',
              }}
            />
          );
        })}
      </div>
      <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-3)' }}>
        Input Level — {level.toFixed(0)}%
      </div>
    </div>
  );
}

// ─── DSP Slider Row ────────────────────────────────────────────────────────────
function SliderRow({ label, value, min, max, step = 1, unit = '', onChange, disabled = false }) {
  return (
    <div style={{ marginBottom: 12, opacity: disabled ? 0.4 : 1, pointerEvents: disabled ? 'none' : 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{label}</span>
        <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
          {value > 0 && unit === ' dB' ? '+' : ''}{value}{unit}
        </span>
      </div>
      <input
        type="range"
        className="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

// ─── Toggle ────────────────────────────────────────────────────────────────────
function Toggle({ checked, onChange, label }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', userSelect: 'none' }}>
      <div style={{ position: 'relative', width: 38, height: 22, flexShrink: 0 }}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          style={{ opacity: 0, width: 0, height: 0, position: 'absolute' }}
        />
        <div style={{
          position: 'absolute', inset: 0,
          background: checked ? 'var(--accent)' : 'var(--bg-4)',
          border: `1px solid ${checked ? 'var(--accent)' : 'var(--border-1)'}`,
          borderRadius: 'var(--r-full)',
          transition: 'all 0.2s ease',
        }} />
        <div style={{
          position: 'absolute',
          top: 3, left: checked ? 19 : 3,
          width: 14, height: 14,
          background: 'white',
          borderRadius: '50%',
          transition: 'left 0.2s ease',
        }} />
      </div>
      {label && <span style={{ fontSize: 13, color: checked ? 'var(--text-0)' : 'var(--text-2)' }}>{label}</span>}
    </label>
  );
}

// ─── DSP Card ─────────────────────────────────────────────────────────────────
function DSPCard({ title, children, enabled, onToggle }) {
  return (
    <div style={{
      background: 'var(--bg-2)',
      border: `1px solid ${enabled === false ? 'var(--border-0)' : 'rgba(12,218,188,0.18)'}`,
      borderRadius: 'var(--r-lg)',
      padding: 16,
      transition: 'border-color 0.2s ease',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>{title}</span>
        {onToggle !== undefined && <Toggle checked={enabled !== false} onChange={onToggle} />}
      </div>
      <div style={{ opacity: enabled === false ? 0.4 : 1, pointerEvents: enabled === false ? 'none' : 'auto', transition: 'opacity 0.2s' }}>
        {children}
      </div>
    </div>
  );
}

// ─── Toast ─────────────────────────────────────────────────────────────────────
function Toast({ toasts }) {
  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`}>
          {t.type === 'success' && <span style={{ color: 'var(--green)' }}>✓</span>}
          {t.type === 'error' && <span style={{ color: 'var(--red)' }}>✕</span>}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

const DEFAULT_CONFIG = {
  noise_suppression_enabled: false,
  mixer_enabled: true,
  eq_enabled: true,
  eq_low_gain: 0.0,
  eq_mid_gain: 0.0,
  eq_high_gain: 0.0,
  comp_enabled: true,
  comp_threshold: -18.0,
  comp_ratio: 2.5,
  comp_attack: 10.0,
  comp_release: 80.0,
  deesser_enabled: true,
  deesser_threshold: -16.0,
  deesser_frequency: 7000.0,
  limiter_enabled: true,
  limiter_threshold: -0.5,
  limiter_release: 10.0,
  output_gain: 6.0,
  pitch_shift: 0.0,
  music_ducking_enabled: true,
  music_base_volume: 1.0,
  music_duck_amount: 0.15,
  music_voice_threshold: -38.0,
  music_attack_ms: 80.0,
  music_release_ms: 600.0,
};

// ─── MixerPage ────────────────────────────────────────────────────────────────
export default function MixerPage() {
  const { isOnline } = useAuth();
  const desktopSession = useDesktopSession();

  // Browser Audio context refs (used purely for VU meter visualization)
  const audioCtxRef = useRef(null);
  const streamRef = useRef(null);
  const analyserRef = useRef(null);
  const [analyser, setAnalyser] = useState(null);
  const [micActive, setMicActive] = useState(false);

  // Local device lists and routing state (both browser-mics and Rust-audio-engine)
  const [micDevices, setMicDevices] = useState([]);
  const [selectedMic, setSelectedMic] = useState('');
  const [outDevices, setOutDevices] = useState([]);
  const [selectedOut, setSelectedOut] = useState('');

  // Native Audio Engine State
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [engineRunning, setEngineRunning] = useState(false);
  const [presets, setPresets] = useState([]);

  // Browser Recording (Coaching / web uploads)
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [sendingAnalysis, setSendingAnalysis] = useState(false);

  // Native Background Music Player (BGM)
  const [bgmFile, setBgmFile] = useState(null);
  const [bgmPlaying, setBgmPlaying] = useState(false);
  const [bgmVolume, setBgmVolume] = useState(70);
  const [bgmLoop, setBgmLoop] = useState(false);

  // Native Voice Test Panel (DSP Loopback tests)
  const [testRecActive, setTestRecActive] = useState(false);
  const [testInfo, setTestInfo] = useState(null);
  const [testPlaying, setTestPlaying] = useState(false);

  // Local Whisper STT
  const [sttConfig, setSttConfig] = useState(loadSttConfig);
  const [localSttRunning, setLocalSttRunning] = useState(false);
  const [localSttStatus, setLocalSttStatus] = useState('Idle');
  const [localTranscript, setLocalTranscript] = useState([]);
  const transcriptEndRef = useRef(null);

  // VB-Cable detection
  const [vbCableInstalled, setVbCableInstalled] = useState(true); // assume true until checked
  const [vbCableInstalling, setVbCableInstalling] = useState(false);

  // UI Toast messages
  const [toasts, setToasts] = useState([]);

  function showToast(message, type = 'info') {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }

  function updateSttConfig(patch) {
    setSttConfig((current) => {
      const next = { ...current, ...patch };
      saveSttConfig(next);
      return next;
    });
  }

  // Pick up STT config edits made on the Settings page (same-tab updates).
  useEffect(() => {
    function syncFromStorage() {
      const next = loadSttConfig();
      setSttConfig((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }
    window.addEventListener('storage', syncFromStorage);
    window.addEventListener('vm_stt_config_changed', syncFromStorage);
    return () => {
      window.removeEventListener('storage', syncFromStorage);
      window.removeEventListener('vm_stt_config_changed', syncFromStorage);
    };
  }, []);

  // Fetch engine settings from Tauri backend
  const fetchBackendConfig = useCallback(async () => {
    try {
      const c = await invoke('get_config');
      setConfig(c);
    } catch {}
  }, []);

  // Fetch native CPAL input/output audio devices
  const fetchDevices = useCallback(async () => {
    try {
      const d = await invoke('get_available_devices');
      setOutDevices(d.outputs || []);
      // If we don't have an active out selection, pick the first one
      if (d.outputs.length && !selectedOut) {
        const vb = d.outputs.find(x => x.name.toLowerCase().includes("cable") && x.name.toLowerCase().includes("input"));
        const defaultOut = vb ? vb.name : d.outputs[0].name;
        setSelectedOut(defaultOut);
        await invoke('set_output_device', { deviceName: defaultOut }).catch(() => {});
      }
    } catch {}
  }, [selectedOut]);

  // Sync sliders to native engine
  const updateEngineConfig = async (patch) => {
    if (!config) return;
    const next = { ...config, ...patch };
    setConfig(next);
    try {
      await invoke('update_config', { config: next });
    } catch {}
  };

  // VB-Cable install handler
  const handleInstallVbCable = async () => {
    setVbCableInstalling(true);
    try {
      await invoke('install_vbcable');
      showToast('VB-Cable installed! Refreshing devices...', 'success');
      // Give Windows a moment to register the new device
      await new Promise(r => setTimeout(r, 2000));
      const installed = await invoke('is_vbcable_installed');
      setVbCableInstalled(installed);
      if (installed) {
        await fetchDevices();
        showToast('VB-Cable is ready', 'success');
      } else {
        showToast('VB-Cable not detected yet — try restarting the app', 'info');
      }
    } catch (err) {
      showToast('VB-Cable installation failed: ' + (err || 'unknown error'), 'error');
    } finally {
      setVbCableInstalling(false);
    }
  };

  // Setup mount effect
  useEffect(() => {
    fetchBackendConfig();
    fetchDevices();

    // Check if VB-Cable is installed
    invoke('is_vbcable_installed').then(installed => {
      setVbCableInstalled(installed);
      if (!installed) console.warn('⚠️ VB-Cable not detected');
    }).catch(() => {});

    // Query active status of audio engine
    invoke('is_audio_running').then(setEngineRunning).catch(() => {});
    invoke('list_presets').then(setPresets).catch(() => {});
    invoke('is_music_playing').then(setBgmPlaying).catch(() => {});
    invoke('is_voice_recording').then(setTestRecActive).catch(() => {});

    // Monitor engine status periodically
    const statusInterval = setInterval(async () => {
      try {
        setEngineRunning(await invoke('is_audio_running'));
        setBgmPlaying(await invoke('is_music_playing'));
        setTestRecActive(await invoke('is_voice_recording'));
        setTestPlaying(await invoke('is_voice_playing'));
      } catch {}
    }, 1000);

    // Register Tauri monitor
    invoke('start_device_monitoring').catch(() => {});

    // Bind event for hot-pluggable devices
    let devicesUnlisten;
    let devicesListenerCancelled = false;
    async function bindDeviceMonitor() {
      try {
        const unlisten = await listen('devices-changed', (event) => {
          const d = event.payload || { inputs: [], outputs: [] };
          setOutDevices(d.outputs);
          showToast('System audio devices changed', 'success');
        });
        if (devicesListenerCancelled) {
          if (typeof unlisten === 'function') unlisten();
        } else {
          devicesUnlisten = unlisten;
        }
      } catch (error) {
        console.warn('Could not attach device listener', error);
      }
    }
    bindDeviceMonitor();

    return () => {
      devicesListenerCancelled = true;
      clearInterval(statusInterval);
      if (typeof devicesUnlisten === 'function') devicesUnlisten();
    };
  }, [fetchBackendConfig, fetchDevices]);

  // Load preset vocal configurations
  const handleLoadPreset = async (name) => {
    try {
      const p = await invoke('load_preset', { presetName: name });
      setConfig(p);
      await invoke('update_config', { config: p });
      showToast(`Vocal preset applied: ${name}`, 'success');
    } catch (err) {
      showToast('Failed to load preset: ' + err, 'error');
    }
  };

  // Open Whisper paths
  async function chooseWhisperPath() {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'Whisper executable', extensions: ['exe'] }],
    });
    if (typeof selected === 'string') updateSttConfig({ whisperPath: selected });
  }

  async function chooseModelPath() {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'Whisper model', extensions: ['bin', 'gguf'] }],
    });
    if (typeof selected === 'string') updateSttConfig({ modelPath: selected });
  }

  async function startLocalStt() {
    if (!isOnline || !desktopSession?.sessionId) {
      setLocalSttStatus('Sign in online to use STT.');
      showToast('STT is available only in online mode', 'error');
      return;
    }
    setLocalSttStatus('Starting local STT...');
    try {
      const coreApi = isTauriAvailable()
        ? await import('@tauri-apps/api/core')
        : { invoke };
      await coreApi.invoke('start_local_stt', {
        config: {
          whisper_path: sttConfig.whisperPath,
          model_path: sttConfig.modelPath,
          language: sttConfig.language,
          translate: sttConfig.translate,
          chunk_seconds: Number(sttConfig.chunkSeconds) || 3,
          overlap_seconds: Number(sttConfig.overlapSeconds) || 1,
          initial_prompt: sttConfig.initialPrompt || null,
        },
      });
      if (isOnline && desktopSession?.sessionId) {
        vmStatusUpdate(desktopSession.sessionId, 'in_call').catch(() => {});
      }
      setLocalSttRunning(true);
      showToast('Local STT started', 'success');
    } catch (err) {
      setLocalSttRunning(false);
      const message = String(err || 'Failed to start local STT');
      setLocalSttStatus(message);
      showToast(message, 'error');
    }
  }

  async function stopLocalStt() {
    try {
      const coreApi = isTauriAvailable()
        ? await import('@tauri-apps/api/core')
        : { invoke };
      await coreApi.invoke('stop_local_stt');
    } catch {
      // already stopped
    }
    setLocalSttRunning(false);
    setLocalSttStatus('Stopped');
    if (isOnline && desktopSession?.sessionId) {
      vmStatusUpdate(desktopSession.sessionId, 'online').catch(() => {});
    }
  }

  // Local browser mic enumerate
  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then((devices) => {
      const mics = devices.filter((d) => d.kind === 'audioinput');
      setMicDevices(mics);
      if (mics.length > 0) {
        const preferredMic = mics.find(x => x.label.toLowerCase().includes("mic") || x.label.toLowerCase().includes("microphone"));
        const defaultMic = preferredMic ? preferredMic.deviceId : mics[0].deviceId;
        setSelectedMic(defaultMic);
        
        const label = preferredMic ? preferredMic.label : mics[0].label;
        if (label) {
          invoke('set_input_device', { deviceName: label }).catch(() => {});
        }
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let transcriptUnlisten;
    let statusUnlisten;
    let cancelled = false;

    async function bindLocalSttEvents() {
      try {
        const eventApi = isTauriAvailable()
          ? await import('@tauri-apps/api/event')
          : { listen };

        transcriptUnlisten = await eventApi.listen('local-stt-transcript', async (event) => {
          if (cancelled) return;
          const text = event.payload?.text;
          const speaker = event.payload?.speaker || 'agent';
          if (!text) return;
          setLocalTranscript((current) => [...current, { id: Date.now() + Math.random(), speaker, text, time: new Date() }]);
          if (isOnline && desktopSession?.sessionId) {
            try {
              await vmTranscriptChunk(
                desktopSession.sessionId,
                text,
                event.payload?.chunk_index ?? Date.now(),
                speaker,
              );
              setLocalSttStatus('Transcript sent to backend');
            } catch (err) {
              const detail = err?.response?.data?.detail || err?.message || 'backend rejected the transcript';
              setLocalSttStatus(`Transcript captured, but upload failed: ${detail}`);
              showToast('Transcript upload failed: ' + detail, 'error');
            }
          }
        });

        statusUnlisten = await eventApi.listen('local-stt-status', (event) => {
          if (cancelled) return;
          const status = event.payload?.status;
          const message = event.payload?.message;
          if (message) setLocalSttStatus(message);
          if (status === 'running') setLocalSttRunning(true);
          if (status === 'stopped' || status === 'error') setLocalSttRunning(false);
        });
      } catch (err) {
        setLocalSttStatus('Could not attach local STT event listeners.');
        showToast('Could not attach STT listeners: ' + (err?.message || err), 'error');
      }
    }

    bindLocalSttEvents();

    return () => {
      cancelled = true;
      transcriptUnlisten?.();
      statusUnlisten?.();
    };
  }, [desktopSession?.sessionId, isOnline]);

  useEffect(() => {
    const container = transcriptEndRef.current?.parentElement;
    if (!container) return;
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 60;
    if (isNearBottom) {
      container.scrollTop = container.scrollHeight;
    }
  }, [localTranscript]);

  useEffect(() => {
    if (localSttRunning && !isOnline) {
      stopLocalStt();
      setLocalSttStatus('Stopped because the desktop app is offline.');
    }
  }, [isOnline, localSttRunning]);

  // Connect native DSP routing selectors
  const changeInputDevice = async (deviceId) => {
    setSelectedMic(deviceId);
    const label = micDevices.find(d => d.deviceId === deviceId)?.label;
    if (label) {
      try {
        await invoke('set_input_device', { deviceName: label });
        if (engineRunning) {
          await invoke('stop_audio');
          await invoke('start_audio');
          showToast('Input device changed', 'success');
        }
      } catch (err) {
        showToast('Failed to apply input device: ' + err, 'error');
      }
    }
  };

  const changeOutputDevice = async (name) => {
    setSelectedOut(name);
    try {
      await invoke('set_output_device', { deviceName: name });
      if (engineRunning) {
        await invoke('stop_audio');
        await invoke('start_audio');
        showToast('Output device changed', 'success');
      }
    } catch (err) {
      showToast('Failed to apply output device: ' + err, 'error');
    }
  };

  // Toggle Microphone (Starts browser audio context AND native Rust audio engine)
  const startMic = useCallback(async () => {
    try {
      // 1. Browser context (VU Meter)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedMic ? { deviceId: { exact: selectedMic } } : true,
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const node = ctx.createAnalyser();
      node.fftSize = 256;
      node.smoothingTimeConstant = 0.8;
      source.connect(node);
      analyserRef.current = node;
      setAnalyser(node);
      setMicActive(true);

      // 2. Native audio engine routing
      const currentInputLabel = micDevices.find(d => d.deviceId === selectedMic)?.label;
      if (currentInputLabel) {
        await invoke('set_input_device', { deviceName: currentInputLabel }).catch(() => {});
      }
      if (selectedOut) {
        await invoke('set_output_device', { deviceName: selectedOut }).catch(() => {});
      }
      await invoke('start_audio');
      setEngineRunning(true);
      showToast('Vocal DSP engine active!', 'success');
    } catch (err) {
      const errorMsg = err?.message || (typeof err === 'string' ? err : 'Unknown error');
      showToast('Engine failed to start: ' + errorMsg, 'error');
    }
  }, [selectedMic, selectedOut, micDevices]);

  const stopMic = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close();
    analyserRef.current = null;
    setAnalyser(null);
    setMicActive(false);

    invoke('stop_audio').catch(() => {});
    setEngineRunning(false);
    showToast('DSP processing chain bypassed', 'info');
  }, []);

  // Browser Recording (webm for cloud AI analysis)
  function startRecording() {
    if (!streamRef.current) { showToast('Start microphone first', 'error'); return; }
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current);
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => setRecordedBlob(new Blob(chunksRef.current, { type: 'audio/webm' }));
    mr.start(200);
    mediaRecorderRef.current = mr;
    setRecording(true);
    setRecordingTime(0);
    setRecordedBlob(null);
    timerRef.current = setInterval(() => setRecordingTime((t) => t + 1), 1000);
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
  }

  async function sendForAnalysis() {
    if (!recordedBlob) return;
    setSendingAnalysis(true);
    try {
      const fd = new FormData();
      fd.append('file', recordedBlob, 'recording.webm');
      await uploadAudio(fd);
      showToast('Recording sent for analysis!', 'success');
      setRecordedBlob(null);
    } catch {
      showToast('Failed to send recording', 'error');
    } finally {
      setSendingAnalysis(false);
    }
  }

  function formatTime(s) {
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  // Native Background Music Player (BGM)
  async function chooseBgmFile() {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: 'Audio files', extensions: ['mp3', 'wav', 'ogg', 'flac'] }],
      });
      if (typeof selected === 'string') {
        await invoke('load_music', { filePath: selected });
        setBgmFile(selected.split(/[\\/]/).pop() || selected);
        showToast('Background track loaded', 'success');
      }
    } catch (err) {
      showToast('Failed to load music: ' + err, 'error');
    }
  }

  async function playBgm() {
    try {
      await invoke('play_music');
      setBgmPlaying(true);
    } catch (err) {
      showToast('Failed to start music: ' + err, 'error');
    }
  }

  async function pauseBgm() {
    try {
      await invoke('pause_music');
      setBgmPlaying(false);
    } catch {}
  }

  async function stopBgm() {
    try {
      await invoke('stop_music');
      setBgmPlaying(false);
    } catch {}
  }

  async function handleVolumeChange(val) {
    setBgmVolume(val);
    try {
      await invoke('set_music_volume', { volume: val / 100 });
    } catch {}
  }

  async function handleLoopChange(loop) {
    setBgmLoop(loop);
    try {
      await invoke('set_music_loop', { looping: loop });
    } catch {}
  }

  // Native Voice DSP Test loopback controls
  async function startTestRec() {
    try {
      await invoke('start_voice_recording');
      setTestRecActive(true);
      showToast('Recording processed signal...', 'info');
    } catch (e) {
      showToast(String(e), 'error');
    }
  }

  async function stopTestRec() {
    try {
      await invoke('stop_voice_recording');
      setTestRecActive(false);
      const [samples, rate, duration] = await invoke('get_voice_recording_info');
      setTestInfo({ samples, rate, duration });
      showToast(`Recorded ${duration.toFixed(1)}s of processed voice`, 'success');
    } catch (e) {
      showToast(String(e), 'error');
    }
  }

  async function playTestRec() {
    try {
      await invoke('play_voice_recording');
      setTestPlaying(true);
    } catch (e) {
      showToast(String(e), 'error');
    }
  }

  async function stopTestPlayback() {
    try {
      await invoke('stop_voice_playback');
      setTestPlaying(false);
    } catch {}
  }

  async function saveTestRec() {
    try {
      const selected = await save({
        filters: [{ name: 'WAV Audio', extensions: ['wav'] }],
        title: 'Save Processed Vocal Test'
      });
      if (selected) {
        await invoke('save_voice_recording', { filePath: selected });
        showToast('Vocal WAV saved successfully!', 'success');
      }
    } catch (e) {
      showToast('Save error: ' + e, 'error');
    }
  }

  async function clearTestRec() {
    try {
      await invoke('clear_voice_recording');
      setTestInfo(null);
      showToast('Test buffer cleared', 'info');
    } catch {}
  }

  return (
    <div className="page">
      {/* VB-Cable missing banner */}
      {!vbCableInstalled && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '12px 16px',
          background: 'var(--warning-bg, #fff3cd)',
          border: '1px solid var(--warning-border, #ffc107)',
          borderRadius: 'var(--r-md, 8px)',
          marginBottom: 12,
          color: 'var(--warning-text, #856404)',
          fontSize: 13.5,
        }}>
          <span style={{ fontSize: 20 }}>&#9888;</span>
          <div style={{ flex: 1 }}>
            <strong>VB-Cable Virtual Audio Driver is not installed.</strong>
            <div style={{ marginTop: 2, opacity: 0.85 }}>
              Your processed voice cannot be routed to other apps (Discord, Zoom, OBS) without it.
            </div>
          </div>
          <button
            className="btn btn-primary btn-sm"
            disabled={vbCableInstalling}
            onClick={handleInstallVbCable}
            style={{ whiteSpace: 'nowrap' }}
          >
            {vbCableInstalling ? 'Installing...' : 'Install VB-Cable'}
          </button>
        </div>
      )}

      {/* Header */}
      <div className="mixer-hero">
        <div className="mixer-hero-left">
          <div className="mixer-hero-icon">
            <Sliders size={20} />
          </div>
          <div>
            <h1 className="page-title">Voice Mixer</h1>
            <p className="page-subtitle">Hardware DSP & vocal profile chain</p>
          </div>
          {engineRunning && (
            <span className="badge badge-green" style={{ marginLeft: 6 }}>
              <span className="rec-dot" style={{ width: 7, height: 7, background: 'var(--green)' }} /> DSP ACTIVE
            </span>
          )}
          {localSttRunning && (
            <span className="badge badge-accent" style={{ marginLeft: 4 }}>
              <span className="waveform" style={{ height: 10 }}>
                <span /><span /><span /><span />
              </span>
              STT LISTENING
            </span>
          )}
        </div>

        {/* Input/Output Selectors + Start STT + Activate */}
        <div className="mixer-hero-right">
          {!localSttRunning ? (
            <button
              className="btn btn-ghost btn-sm"
              onClick={startLocalStt}
              disabled={!isOnline}
              title={isOnline ? 'Start local Whisper transcription' : 'Sign in online to enable STT'}
            >
              <Mic size={13} /> Start Local STT
            </button>
          ) : (
            <button className="btn btn-danger btn-sm" onClick={stopLocalStt}>
              <Square size={13} /> Stop STT
            </button>
          )}
          {micDevices.length > 0 && (
            <select
              className="form-input form-input-sm"
              value={selectedMic}
              onChange={(e) => changeInputDevice(e.target.value)}
              style={{ width: 200 }}
            >
              {micDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Mic ${d.deviceId.slice(0, 8)}`}
                </option>
              ))}
            </select>
          )}

          {outDevices.length > 0 && (
            <select
              className="form-input form-input-sm"
              value={selectedOut}
              onChange={(e) => changeOutputDevice(e.target.value)}
              style={{ width: 200 }}
            >
              {outDevices.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          <button
            className={`btn ${micActive ? 'btn-danger' : 'btn-primary'}`}
            onClick={micActive ? stopMic : startMic}
          >
            {micActive ? <MicOff size={14} /> : <Mic size={14} />}
            {micActive ? 'Bypass processing' : 'Activate chain'}
          </button>
        </div>
      </div>

      {selectedOut && !(selectedOut.toLowerCase().includes("cable") && selectedOut.toLowerCase().includes("input")) && (
        <div style={{
          padding: '12px 16px',
          background: 'rgba(244, 63, 94, 0.08)',
          border: '1px solid rgba(244, 63, 94, 0.25)',
          borderRadius: 'var(--r-md)',
          color: '#F87171',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginBottom: 20,
        }}>
          <span style={{ fontSize: '16px' }}>⚠</span>
          <div>
            <strong>Warning:</strong> The application will not work correctly if the output device is not <strong>VB-Audio CABLE Input</strong> (filtered voice will not be routed to the virtual microphone).
          </div>
        </div>
      )}

      {/* Preset Strips */}
      <div style={{
        padding: '10px 14px',
        background: 'var(--bg-2)',
        border: '1px solid var(--border-0)',
        borderRadius: 'var(--r-md)',
        marginBottom: 20,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap'
      }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Presets</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[
            { key: 'natural',         label: 'Natural' },
            { key: 'clear',           label: 'Clear' },
            { key: 'soft',            label: 'Soft' },
            { key: 'radio',           label: 'Radio' },
            { key: 'ultra_clean',     label: 'Ultra Clean' },
            { key: 'broadcast',       label: 'Broadcast' },
            { key: 'voice_isolation', label: 'Isolation' },
          ].map(({ key, label }) => (
            <button key={key} className="preset-chip" onClick={() => handleLoadPreset(key)}>
              <span className="preset-dot" data-preset={key} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* VU Meter */}
      <div style={{ marginBottom: 20 }}>
        <VUMeter analyser={analyser} />
      </div>

      {/* Live STT Conversation Panel */}
      {(localSttRunning || localTranscript.length > 0) && (
        <div className="stt-panel" style={{ marginBottom: 20 }}>
          <div className="stt-panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <FileText size={15} color="var(--accent)" />
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>Live Conversation</span>
              <span className={`badge ${localSttRunning ? 'badge-green' : 'badge-muted'}`}>
                {localSttRunning ? (
                  <>
                    <span className="waveform" style={{ height: 10 }}><span /><span /><span /><span /></span>
                    Listening
                  </>
                ) : 'Stopped'}
              </span>
              {localSttRunning && (
                <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{localSttStatus}</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setLocalTranscript([])}
                disabled={!localTranscript.length}
              >
                <Trash2 size={13} /> Clear
              </button>
              {localSttRunning && (
                <button className="btn btn-danger btn-sm" onClick={stopLocalStt}>
                  <Square size={13} /> Stop
                </button>
              )}
            </div>
          </div>

          <div className="stt-messages">
            {localTranscript.length === 0 ? (
              <div className="stt-empty">
                <Mic size={20} />
                <span>Listening for conversation... Speak into your microphone.</span>
              </div>
            ) : (
              localTranscript.map((msg) => (
                <div key={msg.id} className={`stt-msg stt-msg-${msg.speaker === 'client' ? 'client' : 'agent'}`}>
                  <div className="stt-msg-avatar">
                    {msg.speaker === 'client' ? 'C' : 'A'}
                  </div>
                  <div className="stt-msg-body">
                    <div className="stt-msg-meta">
                      <span className="stt-msg-speaker">{msg.speaker === 'client' ? 'Client' : 'Agent'}</span>
                      <span className="stt-msg-time">
                        {msg.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                    <div className="stt-msg-text">{msg.text}</div>
                  </div>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>
        </div>
      )}

      {/* DSP Grid 2x2 */}
      <div className="grid-2" style={{ marginBottom: 20 }}>
        {/* Noise Gate */}
        <DSPCard
          title="Noise Suppression (Neural)"
          enabled={config?.noise_suppression_enabled}
          onToggle={(v) => updateEngineConfig({ noise_suppression_enabled: v })}
        >
          <div style={{ padding: '8px 0', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>
            Runs real-time speech enhancement using deep neural networking (RNNoise) to completely filter out keyboard clicks and background static.
          </div>
        </DSPCard>

        {/* EQ */}
        <DSPCard
          title="Equalizer (3-Band)"
          enabled={config?.eq_enabled}
          onToggle={(v) => updateEngineConfig({ eq_enabled: v })}
        >
          <SliderRow label="Low (Bass)" value={config?.eq_low_gain ?? 0} min={-10} max={10} step={0.5} unit=" dB" onChange={(v) => updateEngineConfig({ eq_low_gain: v })} />
          <SliderRow label="Mid (Presence)" value={config?.eq_mid_gain ?? 0} min={-10} max={10} step={0.5} unit=" dB" onChange={(v) => updateEngineConfig({ eq_mid_gain: v })} />
          <SliderRow label="High (Air)" value={config?.eq_high_gain ?? 0} min={-10} max={10} step={0.5} unit=" dB" onChange={(v) => updateEngineConfig({ eq_high_gain: v })} />
        </DSPCard>

        {/* Compressor */}
        <DSPCard
          title="Compressor"
          enabled={config?.comp_enabled}
          onToggle={(v) => updateEngineConfig({ comp_enabled: v })}
        >
          <SliderRow label="Threshold" value={config?.comp_threshold ?? -18} min={-40} max={-5} unit=" dB" onChange={(v) => updateEngineConfig({ comp_threshold: v })} />
          <SliderRow label="Ratio" value={config?.comp_ratio ?? 2.5} min={1} max={10} step={0.5} unit=":1" onChange={(v) => updateEngineConfig({ comp_ratio: v })} />
          <SliderRow label="Attack" value={config?.comp_attack ?? 10} min={1} max={50} unit=" ms" onChange={(v) => updateEngineConfig({ comp_attack: v })} />
          <SliderRow label="Release" value={config?.comp_release ?? 80} min={10} max={500} step={5} unit=" ms" onChange={(v) => updateEngineConfig({ comp_release: v })} />
        </DSPCard>

        {/* De-esser */}
        <DSPCard
          title="De-esser"
          enabled={config?.deesser_enabled}
          onToggle={(v) => updateEngineConfig({ deesser_enabled: v })}
        >
          <SliderRow label="Threshold" value={config?.deesser_threshold ?? -16} min={-50} max={-10} unit=" dB" onChange={(v) => updateEngineConfig({ deesser_threshold: v })} />
          <SliderRow label="Target Frequency" value={config?.deesser_frequency ?? 7000} min={4000} max={10000} step={100} unit=" Hz" onChange={(v) => updateEngineConfig({ deesser_frequency: v })} />
          <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
            Attenuates sibilant frequencies above target range to prevent listener ear fatigue.
          </div>
        </DSPCard>
      </div>

      {/* Grid 2x2 for safety limiter, pitch, and BGM / Ducking */}
      <div className="grid-2" style={{ marginBottom: 20 }}>
        {/* Output Settings (Limiter, Gain, Pitch) */}
        <div style={{ background: 'var(--bg-2)', border: '1px solid var(--border-0)', borderRadius: 'var(--r-lg)', padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Settings size={14} color="var(--accent)" />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>Safety Limiter & Output Chain</span>
          </div>

          <SliderRow label="Output Gain" value={config?.output_gain ?? 6} min={-20} max={20} step={0.5} unit=" dB" onChange={(v) => updateEngineConfig({ output_gain: v })} />
          <SliderRow label="Pitch Shift" value={config?.pitch_shift ?? 0} min={-5} max={5} step={0.5} unit=" st" onChange={(v) => updateEngineConfig({ pitch_shift: v })} />

          <div style={{ borderTop: '1px solid var(--border-0)', marginTop: 14, paddingTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)' }}>Brick-Wall Limiter</span>
              <Toggle checked={config?.limiter_enabled} onChange={(v) => updateEngineConfig({ limiter_enabled: v })} />
            </div>
            <SliderRow label="Safety Ceiling" value={config?.limiter_threshold ?? -0.5} min={-10} max={0} step={0.5} unit=" dBFS" disabled={!config?.limiter_enabled} onChange={(v) => updateEngineConfig({ limiter_threshold: v })} />
            <SliderRow label="Release Time" value={config?.limiter_release ?? 10} min={1} max={50} unit=" ms" disabled={!config?.limiter_enabled} onChange={(v) => updateEngineConfig({ limiter_release: v })} />
          </div>
        </div>

        {/* Native BGM Player & Auto-Ducking */}
        <div style={{ background: 'var(--bg-2)', border: '1px solid var(--border-0)', borderRadius: 'var(--r-lg)', padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Music size={14} color="var(--accent)" />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>Native BGM Player</span>
          </div>

          <button
            className="file-picker"
            onClick={chooseBgmFile}
            style={{
              width: '100%',
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 12px', background: 'var(--bg-3)',
              border: '1px dashed var(--border-1)', borderRadius: 'var(--r-md)',
              cursor: 'pointer', marginBottom: 14, fontSize: 12,
              color: bgmFile ? 'var(--text-0)' : 'var(--text-3)',
              textAlign: 'left'
            }}
          >
            <Upload size={13} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {bgmFile || 'Choose local audio track…'}
            </span>
          </button>

          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button className="btn btn-ghost btn-sm" onClick={playBgm} disabled={!bgmFile || bgmPlaying}>
              <Play size={13} /> Play
            </button>
            <button className="btn btn-ghost btn-sm" onClick={pauseBgm} disabled={!bgmPlaying}>
              <Pause size={13} /> Pause
            </button>
            <button className="btn btn-ghost btn-sm" onClick={stopBgm} disabled={!bgmFile}>
              <Square size={13} /> Stop
            </button>
            <button
              className={`btn btn-sm ${bgmLoop ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => handleLoopChange(!bgmLoop)}
              disabled={!bgmFile}
            >
              ⟳ Loop
            </button>
          </div>

          <SliderRow label="BGM Track Volume" value={bgmVolume} min={0} max={100} unit="%" onChange={handleVolumeChange} />

          <div style={{ borderTop: '1px solid var(--border-0)', marginTop: 14, paddingTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)' }}>Vocal Auto-Ducking</span>
              <Toggle checked={config?.music_ducking_enabled} onChange={(v) => updateEngineConfig({ music_ducking_enabled: v })} />
            </div>
            {config?.music_ducking_enabled && (
              <>
                <SliderRow label="Music Volume while speaking" value={Math.round((config?.music_duck_amount ?? 0.15) * 100)} min={0} max={100} step={5} unit="%" onChange={(v) => updateEngineConfig({ music_duck_amount: v / 100 })} />
                <SliderRow label="Voice Sensitivity" value={config?.music_voice_threshold ?? -38} min={-60} max={0} unit=" dB" onChange={(v) => updateEngineConfig({ music_voice_threshold: v })} />
                <SliderRow label="Duck Attack" value={config?.music_attack_ms ?? 80} min={10} max={200} step={5} unit=" ms" onChange={(v) => updateEngineConfig({ music_attack_ms: v })} />
                <SliderRow label="Restore Speed" value={config?.music_release_ms ?? 600} min={100} max={2000} step={50} unit=" ms" onChange={(v) => updateEngineConfig({ music_release_ms: v })} />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Recording Double Panel */}
      <div className="grid-2">
        {/* Coaching Web Recording (Uploader) */}
        <div style={{
          background: 'var(--bg-2)',
          border: `1px solid ${recording ? 'rgba(244,63,94,0.3)' : 'var(--border-0)'}`,
          borderRadius: 'var(--r-lg)', padding: 16,
          transition: 'border-color 0.2s ease',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Circle size={14} color={recording ? 'var(--red)' : 'var(--text-2)'} />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>Cloud Evaluation Recording</span>
          </div>

          <div style={{
            textAlign: 'center', padding: '18px 0',
            fontFamily: 'monospace', fontSize: 38, fontWeight: 700,
            color: recording ? 'var(--red)' : 'var(--text-0)',
            letterSpacing: '0.05em',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          }}>
            {recording && <span className="rec-dot" style={{ width: 10, height: 10 }} />}
            {formatTime(recordingTime)}
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            {!recording ? (
              <button
                className="btn btn-primary"
                onClick={startRecording}
                disabled={!micActive}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <Circle size={14} /> Start Evaluator
              </button>
            ) : (
              <button
                className="btn btn-danger"
                onClick={stopRecording}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <Square size={14} /> Stop Evaluator
              </button>
            )}
          </div>

          {!micActive && (
            <p style={{ fontSize: 12, color: 'var(--text-3)', textAlign: 'center' }}>
              Activate hardware chain to start recording
            </p>
          )}

          {recordedBlob && !recording && (
            <div style={{
              padding: 12, marginTop: 4,
              background: 'var(--green-soft)',
              border: '1px solid rgba(34,197,94,0.15)',
              borderRadius: 'var(--r-md)',
            }}>
              <div style={{ fontSize: 12, color: 'var(--green)', marginBottom: 8 }}>
                Evaluator Audio ready — {(recordedBlob.size / 1024).toFixed(0)} KB
              </div>
              <div style={{
                height: 30, background: 'var(--bg-4)', borderRadius: 'var(--r-sm)',
                overflow: 'hidden', marginBottom: 10,
                display: 'flex', alignItems: 'center', padding: '0 6px', gap: 2,
              }}>
                {Array.from({ length: 40 }).map((_, i) => (
                  <div key={i} style={{
                    width: 3,
                    height: `${25 + Math.abs(Math.sin(i * 0.9)) * 65}%`,
                    background: 'var(--accent)', borderRadius: 2, opacity: 0.6,
                  }} />
                ))}
              </div>

              {isOnline ? (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={sendForAnalysis}
                  disabled={sendingAnalysis}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  {sendingAnalysis
                    ? <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                    : <Send size={13} />}
                  {sendingAnalysis ? 'Sending…' : 'Send to VoiceScore'}
                </button>
              ) : (
                <p style={{ fontSize: 11, color: 'var(--text-3)', textAlign: 'center' }}>
                  Sign in online to submit recordings
                </p>
              )}
            </div>
          )}
        </div>

        {/* Native DSP Test Loop (Rust Buffer Recording) */}
        <div style={{
          background: 'var(--bg-2)',
          border: `1px solid ${testRecActive ? 'var(--accent)' : 'var(--border-0)'}`,
          borderRadius: 'var(--r-lg)', padding: 16,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Award size={14} color="var(--accent)" />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>Hardware vocal loopback test</span>
          </div>

          <div style={{
            display: 'flex', flexDirection: 'column', gap: 10, margin: '20px 0', alignItems: 'center', justifyContent: 'center', minHeight: 70
          }}>
            <div style={{ fontSize: 13, color: 'var(--text-2)', fontWeight: 500 }}>
              {testRecActive ? (
                <span style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="rec-dot" style={{ width: 8, height: 8 }} /> RECORDING POST-DSP STREAM
                </span>
              ) : testPlaying ? (
                <span style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Play size={12} fill="currentColor" /> PLAYING BACK PROCESSED AUDIO
                </span>
              ) : testInfo ? (
                <span>TEST READY ({testInfo.duration.toFixed(1)}s captured)</span>
              ) : (
                <span style={{ color: 'var(--text-3)' }}>Bypassed / Idle (Max 60 seconds)</span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!testRecActive ? (
              <button className="btn btn-primary" onClick={startTestRec} disabled={!engineRunning} style={{ flex: 1, justifyContent: 'center' }}>
                ● Record Test
              </button>
            ) : (
              <button className="btn btn-danger" onClick={stopTestRec} style={{ flex: 1, justifyContent: 'center' }}>
                ⏹ Stop Test
              </button>
            )}
          </div>

          {testInfo && !testRecActive && (
            <div style={{
              padding: 12, marginTop: 12,
              background: 'var(--bg-3)',
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--border-0)'
            }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                {!testPlaying ? (
                  <button className="btn btn-ghost btn-sm" onClick={playTestRec} style={{ flex: 1, justifyContent: 'center' }}>
                    <Play size={13} /> Play Test
                  </button>
                ) : (
                  <button className="btn btn-danger btn-sm" onClick={stopTestPlayback} style={{ flex: 1, justifyContent: 'center' }}>
                    <Square size={13} /> Stop Play
                  </button>
                )}
                <button className="btn btn-ghost btn-sm" onClick={saveTestRec} style={{ flex: 1, justifyContent: 'center' }}>
                  <Save size={13} /> Save WAV
                </button>
                <button className="btn btn-ghost btn-sm" onClick={clearTestRec} style={{ flex: 1, justifyContent: 'center' }}>
                  <Trash2 size={13} /> Clear
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11, color: 'var(--text-3)' }}>
                <div>Samples: {testInfo.samples.toLocaleString()}</div>
                <div>Sample Rate: {testInfo.rate} Hz</div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Toast toasts={toasts} />
    </div>
  );
}
