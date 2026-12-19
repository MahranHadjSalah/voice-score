import { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import "./App.css";

interface UnifiedConfig {
  noise_suppression_enabled: boolean;
  mixer_enabled: boolean;
  eq_enabled: boolean;
  eq_low_gain: number;
  eq_mid_gain: number;
  eq_high_gain: number;
  comp_enabled: boolean;
  comp_threshold: number;
  comp_ratio: number;
  comp_attack: number;
  comp_release: number;
  deesser_enabled: boolean;
  deesser_threshold: number;
  deesser_frequency: number;
  limiter_enabled: boolean;
  limiter_threshold: number;
  limiter_release: number;
  output_gain: number;
  pitch_shift: number;
  music_ducking_enabled: boolean;
  music_base_volume: number;
  music_duck_amount: number;
  music_voice_threshold: number;
  music_attack_ms: number;
  music_release_ms: number;
}

interface DeviceInfo { id: string; name: string; }
interface AvailableDevices { inputs: DeviceInfo[]; outputs: DeviceInfo[]; }
type Tab = "settings" | "eq" | "comp" | "deesser" | "limiter" | "output" | "music" | "test";

/* ── Parameter Control ─────────────────────────────────────────────────────── */
function Param({
  label, value, min, max, step = 0.1, unit = "", decimals = 1,
  onChange, disabled, wide = false,
}: {
  label: string; value: number; min: number; max: number; step?: number;
  unit?: string; decimals?: number; onChange: (v: number) => void;
  disabled?: boolean; wide?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const pct = ((value - min) / (max - min)) * 100;
  const disp = (value > 0 && min < 0 ? "+" : "") + value.toFixed(decimals);

  const commit = () => {
    const n = parseFloat(draft);
    if (!isNaN(n)) onChange(Math.min(max, Math.max(min, parseFloat(n.toFixed(decimals)))));
    setEditing(false);
  };

  const startEdit = () => {
    if (disabled) return;
    setDraft(value.toFixed(decimals));
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  return (
    <div className={`param${disabled ? " param-off" : ""}${wide ? " param-wide" : ""}`}>
      <div className="param-header">
        <span className="param-label">{label}</span>
        <span className="param-value" onClick={startEdit} title="Click to type value">
          {editing ? (
            <input
              ref={inputRef}
              className="param-input"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
              autoFocus
            />
          ) : (
            <>{disp}<span className="param-unit">{unit}</span></>
          )}
        </span>
      </div>
      <div className="param-track-wrap">
        <div className="param-track">
          <div className="param-fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </div>
        <input
          type="range" min={min} max={max} step={step} value={value}
          disabled={disabled}
          onChange={e => onChange(parseFloat(parseFloat(e.target.value).toFixed(decimals)))}
          className="param-range"
        />
      </div>
      <div className="param-scale">
        <span>{min > 0 || min === 0 ? min : `${min}`}{unit}</span>
        <span>{max > 0 ? `+${max}` : max}{unit}</span>
      </div>
    </div>
  );
}

/* ── Toggle ──────────────────────────────────────────────────────────────── */
function Toggle({ checked, onChange, label, sublabel }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; sublabel?: string;
}) {
  return (
    <div className="tog-row" onClick={() => onChange(!checked)}>
      <div className={`tog-track${checked ? " tog-on" : ""}`}><div className="tog-thumb" /></div>
      <div className="tog-text">
        <span className="tog-lbl">{label}</span>
        {sublabel && <span className="tog-sub">{sublabel}</span>}
      </div>
    </div>
  );
}

/* ── Section ─────────────────────────────────────────────────────────────── */
function Section({ title, badge, enabled, onToggle, children }: {
  title: string; badge?: string; enabled?: boolean; onToggle?: (v: boolean) => void; children: React.ReactNode;
}) {
  return (
    <div className="section">
      <div className="section-head">
        <div className="section-title">
          {badge && <span className="section-badge">{badge}</span>}
          <span>{title}</span>
        </div>
        {onToggle !== undefined && enabled !== undefined && (
          <div className={`tog-track tog-sm${enabled ? " tog-on" : ""}`} onClick={() => onToggle(!enabled)}>
            <div className="tog-thumb" />
          </div>
        )}
      </div>
      <div className="section-body">{children}</div>
    </div>
  );
}

/* ── App ─────────────────────────────────────────────────────────────────── */
export default function App() {
  const [config,   setConfig]   = useState<UnifiedConfig | null>(null);
  const [running,  setRunning]  = useState(false);
  const [tab,      setTab]      = useState<Tab>("settings");
  const [devices,  setDevices]  = useState<AvailableDevices | null>(null);
  const [inDev,    setInDev]    = useState("");
  const [outDev,   setOutDev]   = useState("");
  const [playing,  setPlaying]  = useState(false);
  const [mvol,     setMvol]     = useState(50);
  const [mloop,    setMloop]    = useState(false);
  const [mfile,    setMfile]    = useState("");
  const [toast,    setToast]    = useState<string | null>(null);
  const [testRec,  setTestRec]  = useState(false);
  const [testInfo, setTestInfo] = useState<{ samples: number; rate: number; duration: number } | null>(null);
  const [darkMode, setDarkMode] = useState(true);

  const ping = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2800); };

  useEffect(() => {
    init();
    const iv = setInterval(poll, 1000);
    invoke("start_device_monitoring").catch(() => {});
    const ul = listen<AvailableDevices>("devices-changed", e => {
      setDevices(e.payload);
      ping(`Devices refreshed — ${e.payload.inputs.length} in · ${e.payload.outputs.length} out`);
    });
    return () => { clearInterval(iv); ul.then(f => f()); };
  }, []);

  const init = async () => {
    try {
      const c = await invoke<UnifiedConfig>("get_config"); setConfig(c);
      const d = await invoke<AvailableDevices>("get_available_devices"); setDevices(d);
      
      let selectedIn = "";
      if (d.inputs.length) {
        const mic = d.inputs.find(x => x.name.toLowerCase().includes("mic") || x.name.toLowerCase().includes("microphone"));
        selectedIn = mic ? mic.name : d.inputs[0].name;
        setInDev(selectedIn);
        await invoke("set_input_device", { deviceName: selectedIn }).catch(() => {});
      }

      let selectedOut = "";
      if (d.outputs.length) {
        const vb = d.outputs.find(x => x.name.toLowerCase().includes("cable") && x.name.toLowerCase().includes("input"));
        selectedOut = vb ? vb.name : d.outputs[0].name;
        setOutDev(selectedOut);
        await invoke("set_output_device", { deviceName: selectedOut }).catch(() => {});
      }
    } catch {}
    poll();
  };

  const poll = async () => {
    try {
      setRunning(await invoke<boolean>("is_audio_running"));
      setPlaying(await invoke<boolean>("is_music_playing"));
      setTestRec(await invoke<boolean>("is_voice_recording"));
    } catch {}
  };

  const toggleEngine = async () => {
    try {
      if (running) { await invoke("stop_audio"); }
      else {
        if (inDev) await invoke("set_input_device", { deviceName: inDev });
        if (outDev) await invoke("set_output_device", { deviceName: outDev });
        await invoke("start_audio");
      }
      await poll();
    } catch (e) { ping(`Error: ${e}`); }
  };

  const upd = async (patch: Partial<UnifiedConfig>) => {
    try {
      const cur = await invoke<UnifiedConfig>("get_config");
      const next = { ...cur, ...patch };
      await invoke("update_config", { config: next });
      setConfig(next);
    } catch { try { setConfig(await invoke<UnifiedConfig>("get_config")); } catch {} }
  };

  const loadPreset = async (name: string) => {
    try {
      const p = await invoke<UnifiedConfig>("load_preset", { presetName: name });
      setConfig(p); await invoke("update_config", { config: p });
      ping(`Preset: ${name}`);
    } catch (e) { ping(`${e}`); }
  };

  const pickFile = async () => {
    try {
      const sel = await open({ multiple: false, filters: [{ name: "Audio", extensions: ["mp3", "wav", "ogg", "flac"] }] });
      if (sel && typeof sel === "string") {
        await invoke("load_music", { filePath: sel });
        setMfile(sel.split(/[\\/]/).pop() || sel);
        ping("Track loaded");
      }
    } catch (e) { ping(`${e}`); }
  };

  const togglePlay = async () => {
    try { if (playing) await invoke("pause_music"); else await invoke("play_music"); await poll(); } catch {}
  };
  const stopMusic = async () => { try { await invoke("stop_music"); setMfile(""); await poll(); } catch {} };
  const setVol = async (v: number) => { setMvol(v); try { await invoke("set_music_volume", { volume: v / 100 }); } catch {} };
  const toggleLoop = async () => { const n = !mloop; setMloop(n); try { await invoke("set_music_loop", { looping: n }); } catch {} };

  const startTestRec = async () => { try { await invoke("start_voice_recording"); ping("Recording…"); } catch (e) { ping(`${e}`); } };
  const stopTestRec = async () => {
    try {
      await invoke("stop_voice_recording");
      const [samples, rate, duration] = await invoke<[number, number, number]>("get_voice_recording_info");
      setTestInfo({ samples, rate, duration });
      ping(`Done — ${duration.toFixed(1)}s captured`);
    } catch (e) { ping(`${e}`); }
  };
  const saveTestRec = async () => {
    try {
      const sel = await save({ filters: [{ name: "WAV Audio", extensions: ["wav"] }], title: "Save Recording" });
      if (sel) { await invoke("save_voice_recording", { filePath: sel }); ping(`Saved: ${sel.split(/[\\/]/).pop()}`); }
    } catch (e) { ping(`Error: ${e}`); }
  };
  const clearTestRec = async () => { try { await invoke("clear_voice_recording"); setTestInfo(null); ping("Buffer cleared"); } catch {} };

  const changeDevice = async (type: "input" | "output", name: string) => {
    if (type === "input") setInDev(name); else setOutDev(name);
    const cmd = type === "input" ? "set_input_device" : "set_output_device";
    if (running) {
      try { await invoke("stop_audio"); await invoke(cmd, { deviceName: name }); await invoke("start_audio"); await poll(); }
      catch (e) { ping(`${e}`); }
    } else { try { await invoke(cmd, { deviceName: name }); } catch {} }
  };

  if (!config) return (
    <div className={`boot${darkMode ? " dark" : " light"}`}>
      <div className="boot-logo">
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <rect x="7"  y="18" width="4" height="12" rx="2" fill="white" opacity="0.9"/>
          <rect x="13" y="12" width="4" height="24" rx="2" fill="white"/>
          <rect x="19" y="6"  width="4" height="36" rx="2" fill="white"/>
          <rect x="25" y="10" width="4" height="28" rx="2" fill="white"/>
          <rect x="31" y="16" width="4" height="16" rx="2" fill="white" opacity="0.9"/>
          <rect x="37" y="20" width="4" height="8"  rx="2" fill="white" opacity="0.7"/>
        </svg>
      </div>
      <div className="boot-label">VOICE MIXER PROFESSIONAL</div>
      <div className="boot-bar"><div className="boot-prog" /></div>
    </div>
  );

  const TABS: { id: Tab; label: string; icon: string }[] = [
    { id: "settings", label: "Setup",      icon: "⚙" },
    { id: "eq",       label: "Equaliser",  icon: "≋" },
    { id: "comp",     label: "Compressor", icon: "◉" },
    { id: "deesser",  label: "De-Esser",   icon: "◈" },
    { id: "limiter",  label: "Limiter",    icon: "⊡" },
    { id: "output",   label: "Output",     icon: "▷" },
    { id: "music",    label: "Music",      icon: "♪" },
    { id: "test",     label: "Test",       icon: "●" },
  ];

  const PRESETS = [
    ["natural","Natural"], ["clear","Clear"], ["soft","Soft"], ["radio","Radio"],
    ["ultra_clean","Ultra Clean"], ["broadcast","Broadcast"], ["voice_isolation","Isolation"],
  ];

  const disabled = !config.mixer_enabled;

  return (
    <div className={`shell${darkMode ? " dark" : " light"}`}>

      {/* ═══ SIDEBAR ═══ */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <rect x="2"  y="10" width="3" height="8"  rx="1.5" fill="white" opacity="0.8"/>
              <rect x="7"  y="6"  width="3" height="16" rx="1.5" fill="white"/>
              <rect x="12" y="2"  width="3" height="24" rx="1.5" fill="white"/>
              <rect x="17" y="7"  width="3" height="14" rx="1.5" fill="white"/>
              <rect x="22" y="11" width="3" height="6"  rx="1.5" fill="white" opacity="0.8"/>
            </svg>
          </div>
          <div className="brand-info">
            <span className="brand-name">Voice Mixer</span>
            <span className="brand-edition">Professional</span>
          </div>
        </div>

        <nav className="nav">
          {TABS.map(t => (
            <button
              key={t.id}
              className={`nav-item${tab === t.id ? " nav-active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              <span className="nav-icon">{t.icon}</span>
              <span className="nav-label">{t.label}</span>
              {tab === t.id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className={`status-pill${running ? " status-live" : ""}`}>
            <span className={`status-dot${running ? " dot-live" : ""}`} />
            <span className="status-text">{running ? "ENGINE LIVE" : "ENGINE IDLE"}</span>
          </div>
          <button className={`engine-btn${running ? " engine-stop" : " engine-start"}`} onClick={toggleEngine}>
            {running ? "■  STOP ENGINE" : "▶  START ENGINE"}
          </button>
        </div>
      </aside>

      {/* ═══ MAIN ═══ */}
      <div className="main">

        {/* Header */}
        <header className="topbar">
          <div className="topbar-left">
            <span className="topbar-section">{TABS.find(t => t.id === tab)?.label?.toUpperCase()}</span>
          </div>
          <div className="topbar-right">
            <span className={`badge${config.noise_suppression_enabled ? " badge-on" : ""}`}>NS</span>
            <span className={`badge${config.mixer_enabled ? " badge-on" : ""}`}>MIX</span>
            <span className={`badge${playing ? " badge-amber" : ""}`}>♪</span>
            <button className="theme-toggle" onClick={() => setDarkMode(!darkMode)} title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}>
              {darkMode ? "☀" : "☾"}
            </button>
          </div>
        </header>

        {/* Preset strip */}
        <div className="preset-bar">
          <span className="preset-label">PRESETS</span>
          <div className="preset-list">
            {PRESETS.map(([id, lbl]) => (
              <button key={id} className="preset-btn" onClick={() => loadPreset(id)}>{lbl}</button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="content">

          {/* ─── SETUP ─── */}
          {tab === "settings" && (
            <div className="tab-grid">
              <Section title="Processing Chain" badge="SIG">
                <div className="chain-list">
                  <Toggle
                    checked={config.noise_suppression_enabled}
                    onChange={v => upd({ noise_suppression_enabled: v })}
                    label="Noise Suppression"
                    sublabel="RNNoise neural engine"
                  />
                  <Toggle
                    checked={config.mixer_enabled}
                    onChange={v => upd({ mixer_enabled: v })}
                    label="Vocal Mixer"
                    sublabel="EQ · Comp · De-ess · Limiter"
                  />
                </div>
              </Section>

              <Section title="Audio Devices" badge="DEV">
                <div className="dev-grid">
                  <div className="dev-field">
                    <label className="field-label">INPUT DEVICE</label>
                    <select className="field-select" value={inDev} disabled={running}
                      onChange={e => changeDevice("input", e.target.value)}>
                      {devices?.inputs.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                    </select>
                  </div>
                  <div className="dev-field">
                    <label className="field-label">OUTPUT DEVICE</label>
                    <select className="field-select" value={outDev} disabled={running}
                      onChange={e => changeDevice("output", e.target.value)}>
                      {devices?.outputs.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
                {outDev && !(outDev.toLowerCase().includes("cable") && outDev.toLowerCase().includes("input")) && (
                  <div style={{
                    marginTop: 10,
                    padding: "8px 12px",
                    background: "rgba(244, 63, 94, 0.08)",
                    border: "1px solid rgba(244, 63, 94, 0.25)",
                    borderRadius: "6px",
                    color: "#F87171",
                    fontSize: "12px",
                    lineHeight: "1.4"
                  }}>
                    ⚠ Warning: Selecting an output device other than <strong>VB-Audio CABLE Input</strong> will cause the app to not function correctly (filtered voice will not be routed to the virtual microphone).
                  </div>
                )}
                {running && <div className="info-row info-warn">Stop engine to change device routing</div>}
                <div className="info-row">
                  {devices?.inputs.length ?? 0} input devices · {devices?.outputs.length ?? 0} output devices detected
                </div>
              </Section>
            </div>
          )}

          {/* ─── EQ ─── */}
          {tab === "eq" && (
            <div className="tab-grid">
              <Section title="Equaliser" badge="EQ" enabled={config.eq_enabled} onToggle={v => upd({ eq_enabled: v })}>
                <div className="param-grid">
                  <Param label="Low Shelf  ·  200 Hz"  value={config.eq_low_gain}  min={-10} max={10} step={0.5} unit=" dB" disabled={disabled} onChange={v => upd({ eq_low_gain: v })} />
                  <Param label="Mid Peak  ·  1 kHz"    value={config.eq_mid_gain}  min={-10} max={10} step={0.5} unit=" dB" disabled={disabled} onChange={v => upd({ eq_mid_gain: v })} />
                  <Param label="High Shelf  ·  5 kHz"  value={config.eq_high_gain} min={-10} max={10} step={0.5} unit=" dB" disabled={disabled} onChange={v => upd({ eq_high_gain: v })} />
                </div>
              </Section>
            </div>
          )}

          {/* ─── COMP ─── */}
          {tab === "comp" && (
            <div className="tab-grid">
              <Section title="Compressor" badge="DYN" enabled={config.comp_enabled} onToggle={v => upd({ comp_enabled: v })}>
                <div className="param-grid">
                  <Param label="Threshold" value={config.comp_threshold} min={-40} max={-5}  step={1}   decimals={0} unit=" dB" disabled={disabled} onChange={v => upd({ comp_threshold: v })} />
                  <Param label="Ratio"     value={config.comp_ratio}     min={1}   max={10}  step={0.5} decimals={1} unit=":1"  disabled={disabled} onChange={v => upd({ comp_ratio: v })} />
                  <Param label="Attack"    value={config.comp_attack}    min={1}   max={50}  step={1}   decimals={0} unit=" ms" disabled={disabled} onChange={v => upd({ comp_attack: v })} />
                  <Param label="Release"   value={config.comp_release}   min={10}  max={500} step={5}   decimals={0} unit=" ms" disabled={disabled} onChange={v => upd({ comp_release: v })} />
                </div>
                <div className="meter-row">
                  <span className="meter-label">GAIN REDUCTION</span>
                  <div className="meter-track">
                    <div className="meter-fill" style={{ width: `${Math.min(100, Math.max(0, (config.comp_threshold + 40) / 35 * 100))}%` }} />
                  </div>
                  <span className="meter-val">{config.comp_threshold.toFixed(0)} dB</span>
                </div>
              </Section>
            </div>
          )}

          {/* ─── DE-ESS ─── */}
          {tab === "deesser" && (
            <div className="tab-grid">
              <Section title="De-Esser" badge="DSS" enabled={config.deesser_enabled} onToggle={v => upd({ deesser_enabled: v })}>
                <div className="param-grid">
                  <Param label="Threshold" value={config.deesser_threshold} min={-50} max={-10}    step={1} decimals={0} unit=" dB" disabled={disabled} onChange={v => upd({ deesser_threshold: v })} />
                  <Param label="Frequency" value={config.deesser_frequency} min={4000} max={10000} step={100} decimals={0} unit=" Hz" disabled={disabled} onChange={v => upd({ deesser_frequency: v })} />
                </div>
                <div className="note-box">Attenuates sibilant frequencies above the threshold. Increase frequency for brighter voices.</div>
              </Section>
            </div>
          )}

          {/* ─── LIMITER ─── */}
          {tab === "limiter" && (
            <div className="tab-grid">
              <Section title="Brick-Wall Limiter" badge="LMT" enabled={config.limiter_enabled} onToggle={v => upd({ limiter_enabled: v })}>
                <div className="param-grid">
                  <Param label="Ceiling"  value={config.limiter_threshold} min={-10} max={0}  step={0.5} decimals={1} unit=" dBFS" disabled={disabled} onChange={v => upd({ limiter_threshold: v })} wide />
                  <Param label="Release"  value={config.limiter_release}   min={1}   max={50} step={1}   decimals={0} unit=" ms"   disabled={disabled} onChange={v => upd({ limiter_release: v })} wide />
                </div>
                <div className={`ceiling-strip${config.limiter_threshold > -0.5 ? " ceiling-hot" : ""}`}>
                  <span className="ceiling-label">CEILING</span>
                  <span className="ceiling-val">{config.limiter_threshold.toFixed(1)} dBFS</span>
                  {config.limiter_threshold > -0.5 && <span className="ceiling-warn">⚠ NEAR CLIP</span>}
                </div>
              </Section>
            </div>
          )}

          {/* ─── OUTPUT ─── */}
          {tab === "output" && (
            <div className="tab-grid">
              <Section title="Output" badge="OUT">
                <div className="param-grid">
                  <Param label="Output Gain"  value={config.output_gain} min={-20} max={20} step={0.5} decimals={1} unit=" dB" disabled={disabled} onChange={v => upd({ output_gain: v })} wide />
                  <Param label="Pitch Shift"  value={config.pitch_shift} min={-5}  max={5}  step={0.5} decimals={1} unit=" st" disabled={disabled} onChange={v => upd({ pitch_shift: v })} wide />
                </div>
                <div className="note-box">Pitch shift introduces latency proportional to shift amount. Use only when required.</div>
              </Section>
            </div>
          )}

          {/* ─── MUSIC ─── */}
          {tab === "music" && (
            <div className="tab-grid">
              <Section title="Background Music Player" badge="BGM">
                <div className={`file-picker${mfile ? " file-loaded" : ""}`} onClick={pickFile}>
                  <span className="file-icon">{mfile ? "♪" : "+"}</span>
                  <div className="file-info">
                    <span className="file-name">{mfile || "Select audio file…"}</span>
                    <span className="file-hint">MP3 · WAV · OGG · FLAC</span>
                  </div>
                </div>

                <div className="transport-row">
                  <button className={`t-btn${playing ? " t-pause" : " t-play"}`} onClick={togglePlay} disabled={!mfile}>
                    {playing ? "⏸" : "▶"}
                  </button>
                  <button className="t-btn t-stop" onClick={stopMusic} disabled={!mfile}>■</button>
                  <button className={`t-btn t-loop${mloop ? " t-loop-on" : ""}`} onClick={toggleLoop} disabled={!mfile}>⟳</button>
                  <div className="t-vol">
                    <Param label="Music Volume" value={mvol} min={0} max={100} step={1} decimals={0} unit="%" disabled={!mfile} onChange={setVol} wide />
                  </div>
                </div>
                <div className="note-box">Music is added after noise suppression and vocal processing — it is never run through the voice chain.</div>
              </Section>

              <Section title="Voice Ducking" badge="DUK" enabled={config.music_ducking_enabled} onToggle={v => upd({ music_ducking_enabled: v })}>
                <div className="note-box" style={{ marginBottom: 12 }}>
                  Music automatically lowers when you speak and returns when you stop.
                </div>
                <div className="param-grid">
                  <Param label="Duck Level" value={Math.round((1 - config.music_duck_amount) * 100)} min={0} max={100} step={5} decimals={0} unit="%" disabled={!config.music_ducking_enabled} onChange={v => upd({ music_duck_amount: parseFloat((1 - v / 100).toFixed(2)) })} />
                  <Param label="Voice Threshold" value={config.music_voice_threshold} min={-60} max={0} step={1} decimals={0} unit=" dB" disabled={!config.music_ducking_enabled} onChange={v => upd({ music_voice_threshold: v })} />
                  <Param label="Duck Speed" value={config.music_attack_ms} min={10} max={200} step={5} decimals={0} unit=" ms" disabled={!config.music_ducking_enabled} onChange={v => upd({ music_attack_ms: v })} />
                  <Param label="Restore Speed" value={config.music_release_ms} min={100} max={2000} step={50} decimals={0} unit=" ms" disabled={!config.music_ducking_enabled} onChange={v => upd({ music_release_ms: v })} />
                </div>
                <div className="ceiling-strip">
                  <span className="ceiling-label">DUCK DEPTH</span>
                  <span className="ceiling-val">−{Math.round((1 - config.music_duck_amount) * 100)}% while talking · returns in {config.music_release_ms}ms</span>
                </div>
              </Section>
            </div>
          )}

          {/* ─── TEST ─── */}
          {tab === "test" && (
            <div className="tab-grid">
              <Section title="Voice Test — Record & Save" badge="REC">
                <div className="test-meta">
                  <div className="test-meta-row">
                    <span className="test-meta-label">STATUS</span>
                    <span className={`test-meta-val${testRec ? " val-rec" : ""}`}>
                      {testRec ? "● RECORDING" : testInfo ? "READY" : "STANDBY"}
                    </span>
                  </div>
                  <div className="test-note">Engine must be running · Max 60 seconds · Records post-processing signal</div>
                </div>

                <div className="test-actions">
                  <button
                    className={`action-btn${testRec ? " action-rec-active" : " action-rec"}`}
                    onClick={testRec ? stopTestRec : startTestRec}
                    disabled={!running}
                  >
                    {testRec ? "⏹  STOP" : "●  RECORD"}
                  </button>
                  <button className="action-btn action-save" onClick={saveTestRec} disabled={!testInfo || testRec}>
                    ↓  SAVE WAV
                  </button>
                  <button className="action-btn action-clear" onClick={clearTestRec} disabled={!testInfo || testRec}>
                    ✕  CLEAR
                  </button>
                </div>

                {testInfo && (
                  <div className="test-readout">
                    <div className="readout-row">
                      <span className="readout-label">DURATION</span>
                      <span className="readout-val">{testInfo.duration.toFixed(2)} s</span>
                    </div>
                    <div className="readout-row">
                      <span className="readout-label">SAMPLES</span>
                      <span className="readout-val">{testInfo.samples.toLocaleString()}</span>
                    </div>
                    <div className="readout-row">
                      <span className="readout-label">SAMPLE RATE</span>
                      <span className="readout-val">{testInfo.rate} Hz</span>
                    </div>
                  </div>
                )}
              </Section>
            </div>
          )}

        </div>{/* /content */}

        {/* Status bar */}
        <div className="statusbar">
          <div className="sb-group">
            <span className={`sb-item${running ? " sb-green" : " sb-muted"}`}>
              <span className={`sb-dot${running ? " sb-dot-live" : ""}`} />
              {running ? "ENGINE RUNNING" : "ENGINE STOPPED"}
            </span>
            <span className="sb-sep" />
            <span className={`sb-item${config.noise_suppression_enabled ? " sb-accent" : " sb-muted"}`}>NOISE SUPPRESSION {config.noise_suppression_enabled ? "ON" : "OFF"}</span>
            <span className="sb-sep" />
            <span className={`sb-item${config.mixer_enabled ? " sb-accent" : " sb-muted"}`}>MIXER {config.mixer_enabled ? "ACTIVE" : "BYPASS"}</span>
            <span className="sb-sep" />
            <span className={`sb-item${playing ? " sb-accent" : " sb-muted"}`}>MUSIC {playing ? "PLAYING" : "STOPPED"}</span>
          </div>
          <div className="sb-group">
            <span className="sb-item sb-muted">OUT {config.output_gain > 0 ? "+" : ""}{config.output_gain.toFixed(1)} dB</span>
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}