use cpal::traits::{DeviceTrait, HostTrait};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

mod audio_engine;
mod dsp_processor;
mod music_player;
mod noise_suppressor;
mod voice_recorder;

use audio_engine::{UnifiedAudioEngine, UnifiedConfig};

pub struct AppState {
    audio_engine: Arc<Mutex<UnifiedAudioEngine>>,
    presets: Arc<Mutex<HashMap<String, UnifiedConfig>>>,
    config_dir: PathBuf,
    device_monitor_active: Arc<Mutex<bool>>,
}

#[derive(Serialize, Deserialize, Clone)]
struct DeviceInfo {
    id: String,
    name: String,
}

#[derive(Serialize, Deserialize, Clone)]
struct AvailableDevices {
    inputs: Vec<DeviceInfo>,
    outputs: Vec<DeviceInfo>,
}

impl AppState {
    pub fn new() -> Result<Self, String> {
        let config_dir = dirs::config_dir()
            .ok_or("Cannot find config directory")?
            .join("unified-voice-mixer");

        fs::create_dir_all(&config_dir)
            .map_err(|e| format!("Failed to create config dir: {}", e))?;

        let mut presets = HashMap::new();

        // Natural preset — warm, transparent, minimal processing
        // Goal: sounds like a good condenser mic with gentle polish.
        // Light compression, slight warmth boost, no harshness removal beyond limiter.
        presets.insert(
            "natural".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: 2.0,  // slight warmth/body boost
                eq_mid_gain: 0.0,  // midrange untouched — natural presence
                eq_high_gain: 1.0, // very subtle air, not hyped
                comp_enabled: true,
                comp_threshold: -24.0,  // light threshold — only catches peaks
                comp_ratio: 1.8,        // very gentle ratio — minimal squashing
                comp_attack: 20.0,      // slow attack — preserves voice transients
                comp_release: 150.0,    // long release — natural breath
                deesser_enabled: false, // off — natural preset keeps full sibilance
                deesser_threshold: -16.0,
                deesser_frequency: 7000.0,
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 15.0,
                output_gain: 5.0, // moderate gain — let the mic do the work
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0, // unused in mix — MusicPlayer volume slider is the control
                music_duck_amount: 0.12, // duck to 12% while talking
                music_voice_threshold: -40.0, // sensitive — catches soft speech
                music_attack_ms: 80.0,  // smooth duck-down
                music_release_ms: 700.0, // slow restore — natural feel
            },
        );

        // Clear preset — bright, articulate, forward-sounding
        // Goal: cuts through a mix, every consonant is crisp and intelligible.
        // Strong high-mid boost, tight fast compression, active de-esser to control brightness.
        presets.insert(
            "clear".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: -5.0, // cut mud/boxiness aggressively
                eq_mid_gain: 5.0,  // strong upper-mid presence boost (cuts through)
                eq_high_gain: 6.0, // strong air/clarity boost
                comp_enabled: true,
                comp_threshold: -16.0, // tighter threshold — keeps dynamics controlled
                comp_ratio: 4.0,       // noticeable compression for consistent level
                comp_attack: 3.0,      // fast — clamps transients quickly
                comp_release: 40.0,    // snappy release — punchy feel
                deesser_enabled: true, // on — needed to tame the treble boost
                deesser_threshold: -14.0,
                deesser_frequency: 8000.0, // higher freq targets true sibilance
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 5.0,
                output_gain: 9.0, // louder perceived loudness to reinforce "clarity"
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.10, // duck to 10% — crisp, decisive
                music_voice_threshold: -35.0,
                music_attack_ms: 50.0,
                music_release_ms: 500.0,
            },
        );

        // Soft preset — warm, rounded, intimate, podcast/ASMR character
        // Goal: sounds close-mic'd and cozy. Heavy low-end warmth, rolled-off highs,
        // heavy compression for very consistent "pillowy" level, no sibilance at all.
        presets.insert(
            "soft".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: 6.0,   // heavy warmth/bass boost — thick body
                eq_mid_gain: -2.0,  // scoop out nasality
                eq_high_gain: -6.0, // strongly roll off highs — no edge or brightness
                comp_enabled: true,
                comp_threshold: -28.0, // very low threshold — compresses almost everything
                comp_ratio: 6.0,       // heavy ratio — very consistent/flat output level
                comp_attack: 25.0,     // slow attack — transients breathe through warmly
                comp_release: 250.0,   // very long release — smooth, pillowy feel
                deesser_enabled: true, // on — suppress any remaining sibilance
                deesser_threshold: -12.0, // aggressive threshold
                deesser_frequency: 6000.0, // lower freq catches more sibilance
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 20.0,
                output_gain: 4.0, // softer overall output — quiet and intimate
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.20, // duck to 20% — softer reduction to match intimate preset
                music_voice_threshold: -45.0, // very sensitive threshold
                music_attack_ms: 120.0,  // very gentle duck-down
                music_release_ms: 1200.0, // very slow restore — silky smooth
            },
        );

        // Radio preset — classic FM broadcast / telephone character
        // Goal: instant "radio DJ" sound. Strong bandpass EQ (cut lows AND highs),
        // heavy limiting for maximum consistent loudness, signature "AM/FM" mid honk.
        presets.insert(
            "radio".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: -8.0, // cut bass hard — telephone bandpass character
                eq_mid_gain: 7.0,  // strong midrange honk — classic "on-air" sound
                eq_high_gain: 3.0, // slight presence, then limiter tames it
                comp_enabled: true,
                comp_threshold: -12.0, // very aggressive threshold
                comp_ratio: 8.0,       // heavy ratio — broadcast loudness war style
                comp_attack: 1.0,      // ultra fast attack — clamps everything
                comp_release: 25.0,    // tight release — pumpy broadcast feel
                deesser_enabled: true,
                deesser_threshold: -10.0, // very aggressive — needed after hard compression
                deesser_frequency: 7500.0,
                limiter_enabled: true,
                limiter_threshold: -0.3, // very hot ceiling
                limiter_release: 3.0,
                output_gain: 10.0, // maximum perceived loudness
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.05, // duck to 5% — near-silence, broadcast style
                music_voice_threshold: -30.0, // only triggers on real voice, not breath
                music_attack_ms: 20.0,   // snappy duck-down
                music_release_ms: 200.0, // fast restore — punchy radio feel
            },
        );

        // ULTRA CLEAN - Maximum noise suppression (NEW)
        presets.insert(
            "ultra_clean".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: true, // CRITICAL: Always on
                mixer_enabled: true,

                // Aggressive EQ to enhance voice clarity
                eq_enabled: true,
                eq_low_gain: -4.0,
                eq_mid_gain: 4.0,
                eq_high_gain: 2.0,

                comp_enabled: true,
                comp_threshold: -22.0,
                comp_ratio: 4.0,
                comp_attack: 3.0,
                comp_release: 80.0,

                deesser_enabled: true,
                deesser_threshold: -13.0, // was -25, raised so voice isn't crushed
                deesser_frequency: 7000.0,

                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 5.0,

                output_gain: 8.0, // was 3.0
                pitch_shift: 0.0,

                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.0, // full mute while talking for cleaner monitoring
                music_voice_threshold: -50.0,
                music_attack_ms: 20.0,
                music_release_ms: 900.0,
            },
        );

        // BROADCAST QUALITY - Pro settings
        presets.insert(
            "broadcast".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: true,
                mixer_enabled: true,

                eq_enabled: true,
                eq_low_gain: -6.0,
                eq_mid_gain: 5.0,
                eq_high_gain: 1.5,

                comp_enabled: true,
                comp_threshold: -18.0,
                comp_ratio: 5.0,
                comp_attack: 2.0,
                comp_release: 60.0,

                deesser_enabled: true,
                deesser_threshold: -11.0, // was -22
                deesser_frequency: 7500.0,

                limiter_enabled: true,
                limiter_threshold: -0.3,
                limiter_release: 3.0,

                output_gain: 9.0, // was 4.0
                pitch_shift: 0.0,

                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.05, // duck to 5% — professional broadcast depth
                music_voice_threshold: -35.0,
                music_attack_ms: 20.0,
                music_release_ms: 200.0,
            },
        );

        // VOICE ISOLATION - Maximum noise removal
        presets.insert(
            "voice_isolation".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: true,
                mixer_enabled: true,

                eq_enabled: true,
                eq_low_gain: -8.0,
                eq_mid_gain: 6.0,
                eq_high_gain: 0.0,

                comp_enabled: true,
                comp_threshold: -24.0,
                comp_ratio: 5.0,
                comp_attack: 2.0,
                comp_release: 60.0,

                deesser_enabled: true,
                deesser_threshold: -12.0, // was -20
                deesser_frequency: 8000.0,

                limiter_enabled: true,
                limiter_threshold: -0.3,
                limiter_release: 3.0,

                output_gain: 10.0, // was 5.0
                pitch_shift: 0.0,

                music_ducking_enabled: false,
                music_base_volume: 1.0,
                music_duck_amount: 0.0, // complete silence while talking (isolation mode)
                music_voice_threshold: -50.0,
                music_attack_ms: 50.0,
                music_release_ms: 500.0,
            },
        );

        let audio_engine = UnifiedAudioEngine::new()?;

        // FIX: Load the saved config on startup so user settings persist across restarts.
        // get_config() now always returns the live in-memory config, so we seed the engine
        // with the saved file here at init time rather than re-reading the file on every call.
        let config_path = config_dir.join("user_config.json");
        if let Ok(content) = fs::read_to_string(&config_path) {
            if let Ok(saved_config) = serde_json::from_str::<UnifiedConfig>(&content) {
                audio_engine.update_config(saved_config);
                println!("✅ Restored saved config from disk");
            }
        }

        Ok(Self {
            audio_engine: Arc::new(Mutex::new(audio_engine)),
            presets: Arc::new(Mutex::new(presets)),
            config_dir,
            device_monitor_active: Arc::new(Mutex::new(false)),
        })
    }

    fn load_user_config(&self) -> Option<UnifiedConfig> {
        let config_path = self.config_dir.join("user_config.json");
        if let Ok(content) = fs::read_to_string(config_path) {
            serde_json::from_str(&content).ok()
        } else {
            None
        }
    }

    fn save_user_config(&self, config: &UnifiedConfig) -> Result<(), String> {
        let config_path = self.config_dir.join("user_config.json");
        let json = serde_json::to_string_pretty(config)
            .map_err(|e| format!("Failed to serialize config: {}", e))?;
        fs::write(config_path, json).map_err(|e| format!("Failed to write config: {}", e))?;
        Ok(())
    }
}

// Helper function to get current device list
fn get_current_device_snapshot() -> Result<AvailableDevices, String> {
    let host = cpal::default_host();

    let input_devices = host
        .input_devices()
        .map_err(|e| format!("Failed to get input devices: {}", e))?;

    let output_devices = host
        .output_devices()
        .map_err(|e| format!("Failed to get output devices: {}", e))?;

    let inputs: Vec<DeviceInfo> = input_devices
        .enumerate()
        .filter_map(|(i, device): (usize, _)| {
            device.name().ok().map(|name| DeviceInfo {
                id: format!("input_{}", i),
                name,
            })
        })
        .collect();

    let outputs: Vec<DeviceInfo> = output_devices
        .enumerate()
        .filter_map(|(i, device): (usize, _)| {
            device.name().ok().map(|name| DeviceInfo {
                id: format!("output_{}", i),
                name,
            })
        })
        .collect();

    Ok(AvailableDevices { inputs, outputs })
}

// Device change monitor - runs in background thread
fn start_device_monitor(app_handle: AppHandle, state: State<'_, AppState>) {
    let mut is_active = state.device_monitor_active.lock();
    if *is_active {
        println!("🔍 Device monitor already running");
        return;
    }
    *is_active = true;
    drop(is_active);

    thread::spawn(move || {
        println!("🔍 Starting audio device monitor...");

        let mut previous_devices = get_current_device_snapshot().ok();

        loop {
            thread::sleep(Duration::from_secs(2)); // Check every 2 seconds

            if let Ok(current_devices) = get_current_device_snapshot() {
                let changed = match &previous_devices {
                    Some(prev) => {
                        // Check if device lists have changed
                        prev.inputs.len() != current_devices.inputs.len()
                            || prev.outputs.len() != current_devices.outputs.len()
                            || !devices_match(&prev.inputs, &current_devices.inputs)
                            || !devices_match(&prev.outputs, &current_devices.outputs)
                    }
                    None => true,
                };

                if changed {
                    println!("🔄 Audio devices changed! Notifying frontend...");
                    println!(
                        "   Inputs: {} → {}",
                        previous_devices
                            .as_ref()
                            .map(|d| d.inputs.len())
                            .unwrap_or(0),
                        current_devices.inputs.len()
                    );
                    println!(
                        "   Outputs: {} → {}",
                        previous_devices
                            .as_ref()
                            .map(|d| d.outputs.len())
                            .unwrap_or(0),
                        current_devices.outputs.len()
                    );

                    // Emit event to frontend
                    let _ = app_handle.emit("devices-changed", current_devices.clone());

                    previous_devices = Some(current_devices);
                }
            }
        }
    });
}

// Helper to compare device lists
fn devices_match(list1: &[DeviceInfo], list2: &[DeviceInfo]) -> bool {
    if list1.len() != list2.len() {
        return false;
    }

    for (d1, d2) in list1.iter().zip(list2.iter()) {
        if d1.name != d2.name {
            return false;
        }
    }

    true
}

// -------------------- VB-Cable Commands --------------------
#[tauri::command]
fn is_vbcable_installed() -> bool {
    let host = cpal::default_host();
    if let Ok(devices) = host.output_devices() {
        for device in devices {
            if let Ok(name) = device.name() {
                let lower = name.to_lowercase();
                if lower.contains("cable") || lower.contains("vb-audio") {
                    return true;
                }
            }
        }
    }
    false
}

#[tauri::command]
fn install_vbcable(app: AppHandle) -> Result<(), String> {
    // Delegates to audio_commands version — kept here for lib.rs compatibility
    Err("VB-Cable install is handled via audio_commands module".to_string())
}

// -------------------- Audio Engine Commands --------------------
#[tauri::command]
fn start_audio(state: State<'_, AppState>) -> Result<(), String> {
    state.audio_engine.lock().start()
}

#[tauri::command]
fn stop_audio(state: State<'_, AppState>) -> Result<(), String> {
    state.audio_engine.lock().stop();
    Ok(())
}

#[tauri::command]
fn is_audio_running(state: State<'_, AppState>) -> bool {
    state.audio_engine.lock().is_running()
}

#[tauri::command]
fn update_config(state: State<'_, AppState>, config: UnifiedConfig) -> Result<(), String> {
    state.audio_engine.lock().update_config(config.clone());
    state.save_user_config(&config)?;
    Ok(())
}

#[tauri::command]
fn get_config(state: State<'_, AppState>) -> UnifiedConfig {
    // FIX: Always return the live in-memory config from the engine.
    // Previously this loaded from user_config.json first, which caused a race
    // condition: updateConfig() would call get_config() to merge changes, but
    // the file write might not have finished yet, so it would read stale values
    // and undo the last change. The file is still written on every update for
    // persistence across restarts — we just don't use it as the primary source
    // while the app is running.
    state.audio_engine.lock().get_config()
}

#[tauri::command]
fn get_available_devices(state: State<'_, AppState>) -> Result<AvailableDevices, String> {
    let (inputs, outputs) = state.audio_engine.lock().get_available_devices()?;

    let input_devices = inputs
        .into_iter()
        .map(|(id, name)| DeviceInfo { id, name })
        .collect();

    let output_devices = outputs
        .into_iter()
        .map(|(id, name)| DeviceInfo { id, name })
        .collect();

    Ok(AvailableDevices {
        inputs: input_devices,
        outputs: output_devices,
    })
}

#[tauri::command]
fn set_input_device(state: State<'_, AppState>, device_name: String) -> Result<(), String> {
    state
        .audio_engine
        .lock()
        .set_selected_input(Some(device_name));
    Ok(())
}

#[tauri::command]
fn set_output_device(state: State<'_, AppState>, device_name: String) -> Result<(), String> {
    state
        .audio_engine
        .lock()
        .set_selected_output(Some(device_name));
    Ok(())
}

#[tauri::command]
fn load_preset(state: State<'_, AppState>, preset_name: String) -> Result<UnifiedConfig, String> {
    let presets = state.presets.lock();
    let config = presets
        .get(&preset_name)
        .cloned()
        .ok_or_else(|| format!("Preset '{}' not found", preset_name))?;
    Ok(config)
}

#[tauri::command]
fn save_preset(
    state: State<'_, AppState>,
    preset_name: String,
    config: UnifiedConfig,
) -> Result<(), String> {
    let mut presets = state.presets.lock();
    presets.insert(preset_name.clone(), config.clone());

    let preset_path = state.config_dir.join(format!("{}.json", preset_name));
    let json = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize preset: {}", e))?;
    fs::write(preset_path, json).map_err(|e| format!("Failed to write preset: {}", e))?;

    Ok(())
}

#[tauri::command]
fn list_presets(state: State<'_, AppState>) -> Vec<String> {
    let presets = state.presets.lock();
    presets.keys().cloned().collect()
}

// -------------------- Music Player Commands --------------------
#[tauri::command]
fn load_music(state: State<'_, AppState>, file_path: String) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.load(&file_path)
}

#[tauri::command]
fn play_music(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.play()
}

#[tauri::command]
fn pause_music(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.pause();
    Ok(())
}

#[tauri::command]
fn stop_music(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.stop();
    Ok(())
}

#[tauri::command]
fn set_music_volume(state: State<'_, AppState>, volume: f32) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.set_volume(volume);
    Ok(())
}

#[tauri::command]
fn is_music_playing(state: State<'_, AppState>) -> bool {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.is_playing()
}

#[tauri::command]
fn get_music_position(state: State<'_, AppState>) -> f32 {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.get_position()
}

#[tauri::command]
fn set_music_loop(state: State<'_, AppState>, looping: bool) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let music_player = engine.get_music_player();
    music_player.set_loop(looping);
    Ok(())
}

// -------------------- Voice Recorder Commands --------------------
#[tauri::command]
fn start_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.start_recording();
    Ok(())
}

#[tauri::command]
fn stop_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.stop_recording();
    Ok(())
}

#[tauri::command]
fn is_voice_recording(state: State<'_, AppState>) -> bool {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.is_recording()
}

#[tauri::command]
fn play_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.start_playback()
}

#[tauri::command]
fn stop_voice_playback(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.stop_playback();
    Ok(())
}

#[tauri::command]
fn is_voice_playing(state: State<'_, AppState>) -> bool {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.is_playing()
}

#[tauri::command]
fn get_voice_recording_info(state: State<'_, AppState>) -> (usize, u32, f32) {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.get_info()
}

#[tauri::command]
fn save_voice_recording(state: State<'_, AppState>, file_path: String) -> Result<(), String> {
    use std::path::Path;
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.save_to_wav(Path::new(&file_path))
}

#[tauri::command]
fn clear_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock();
    let recorder = engine.get_voice_recorder();
    recorder.clear();
    Ok(())
}

// -------------------- Window Commands --------------------
#[tauri::command]
fn show_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn hide_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

// -------------------- Device Monitor Commands --------------------
#[tauri::command]
fn start_device_monitoring(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    start_device_monitor(app, state);
    Ok(())
}

// -------------------- System Tray Setup --------------------
fn create_tray_menu(app: &AppHandle) -> Result<Menu<tauri::Wry>, tauri::Error> {
    let menu = Menu::new(app)?;

    // Title / Status
    let title_item =
        MenuItem::with_id(app, "title", "🎙️ Unified Voice Mixer", false, None::<&str>)?;
    menu.append(&title_item)?;

    menu.append(&PredefinedMenuItem::separator(app)?)?;

    // Quick Show/Hide
    let show_item = MenuItem::with_id(app, "show", "📱 Open Dashboard", true, None::<&str>)?;
    menu.append(&show_item)?;

    menu.append(&PredefinedMenuItem::separator(app)?)?;

    // Audio Controls submenu
    let audio_menu = Submenu::with_items(
        app,
        "🎚️ Audio Engine",
        true,
        &[
            &MenuItem::with_id(
                app,
                "start_audio",
                "▶️  Start Processing",
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(app, "stop_audio", "⏹️  Stop Processing", true, None::<&str>)?,
            &MenuItem::with_id(
                app,
                "audio_separator",
                "───────────────",
                false,
                None::<&str>,
            )?,
            &MenuItem::with_id(
                app,
                "refresh_devices",
                "🔄 Refresh Audio Devices",
                true,
                None::<&str>,
            )?,
        ],
    )?;
    menu.append(&audio_menu)?;

    // Processing Mode submenu
    let mode_menu = Submenu::with_items(
        app,
        "⚙️ Processing Mode",
        true,
        &[
            &MenuItem::with_id(
                app,
                "mode_both",
                "🔊 Full Chain (NS + DSP)",
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(
                app,
                "mode_noise",
                "🎯 Noise Suppression Only",
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(
                app,
                "mode_mixer",
                "🎛️  DSP Processing Only",
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(
                app,
                "mode_none",
                "⚡ Passthrough (No Processing)",
                true,
                None::<&str>,
            )?,
        ],
    )?;
    menu.append(&mode_menu)?;

    // Presets submenu
    let presets_menu = Submenu::with_items(
        app,
        "🎨 Voice Presets",
        true,
        &[
            &MenuItem::with_id(
                app,
                "preset_natural",
                "🌿 Natural Voice",
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(app, "preset_clear", "💎 Crystal Clear", true, None::<&str>)?,
            &MenuItem::with_id(app, "preset_soft", "☁️  Soft & Smooth", true, None::<&str>)?,
            &MenuItem::with_id(
                app,
                "preset_radio",
                "📻 Radio Broadcast",
                true,
                None::<&str>,
            )?,
        ],
    )?;
    menu.append(&presets_menu)?;

    menu.append(&PredefinedMenuItem::separator(app)?)?;

    // Music player submenu
    let music_menu = Submenu::with_items(
        app,
        "🎵 Background Music",
        true,
        &[
            &MenuItem::with_id(app, "music_play", "▶️  Play", true, None::<&str>)?,
            &MenuItem::with_id(app, "music_pause", "⏸️  Pause", true, None::<&str>)?,
            &MenuItem::with_id(app, "music_stop", "⏹️  Stop", true, None::<&str>)?,
            &MenuItem::with_id(
                app,
                "music_separator",
                "───────────────",
                false,
                None::<&str>,
            )?,
            &MenuItem::with_id(
                app,
                "music_load",
                "📁 Load Music File...",
                true,
                None::<&str>,
            )?,
        ],
    )?;
    menu.append(&music_menu)?;

    menu.append(&PredefinedMenuItem::separator(app)?)?;

    // Help & Info
    let help_menu = Submenu::with_items(
        app,
        "ℹ️  Help & Info",
        true,
        &[
            &MenuItem::with_id(app, "help_docs", "📖 Documentation", true, None::<&str>)?,
            &MenuItem::with_id(app, "help_about", "ℹ️  About", true, None::<&str>)?,
            &MenuItem::with_id(app, "help_version", "🏷️  Version Info", true, None::<&str>)?,
        ],
    )?;
    menu.append(&help_menu)?;

    menu.append(&PredefinedMenuItem::separator(app)?)?;

    // Quit
    let quit_item = MenuItem::with_id(app, "quit", "❌ Quit Application", true, None::<&str>)?;
    menu.append(&quit_item)?;

    Ok(menu)
}

fn handle_tray_event(app: &AppHandle, event: TrayIconEvent) {
    match event {
        TrayIconEvent::Click { button, .. } => {
            // Only toggle window on LEFT click
            // Right click shows menu automatically, so we don't interfere
            if button == tauri::tray::MouseButton::Left {
                if let Some(window) = app.get_webview_window("main") {
                    if window.is_visible().unwrap_or(false) {
                        let _ = window.hide();
                    } else {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
            }
        }
        _ => {}
    }
}

fn handle_menu_event(app: &AppHandle, event: tauri::menu::MenuEvent) {
    let state = app.state::<AppState>();

    match event.id().as_ref() {
        "show" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        "start_audio" => {
            if let Err(e) = state.audio_engine.lock().start() {
                eprintln!("Failed to start audio: {}", e);
            } else {
                println!("✅ Audio started from system tray");
            }
        }
        "stop_audio" => {
            state.audio_engine.lock().stop();
            println!("⏹️ Audio stopped from system tray");
        }
        "refresh_devices" => {
            println!("🔄 Refreshing audio devices...");
            // Device list will auto-refresh via monitoring
        }
        "mode_noise" => {
            let mut config = state.audio_engine.lock().get_config();
            config.noise_suppression_enabled = true;
            config.mixer_enabled = false;
            state.audio_engine.lock().update_config(config.clone());
            let _ = state.save_user_config(&config);
            println!("🎯 Mode: Noise Suppression Only");
        }
        "mode_mixer" => {
            let mut config = state.audio_engine.lock().get_config();
            config.noise_suppression_enabled = false;
            config.mixer_enabled = true;
            state.audio_engine.lock().update_config(config.clone());
            let _ = state.save_user_config(&config);
            println!("🎛️ Mode: DSP Processing Only");
        }
        "mode_both" => {
            let mut config = state.audio_engine.lock().get_config();
            config.noise_suppression_enabled = true;
            config.mixer_enabled = true;
            state.audio_engine.lock().update_config(config.clone());
            let _ = state.save_user_config(&config);
            println!("🔊 Mode: Full Chain (NS + DSP)");
        }
        "mode_none" => {
            let mut config = state.audio_engine.lock().get_config();
            config.noise_suppression_enabled = false;
            config.mixer_enabled = false;
            state.audio_engine.lock().update_config(config.clone());
            let _ = state.save_user_config(&config);
            println!("⚡ Mode: Passthrough");
        }
        "preset_natural" => {
            if let Ok(preset) = load_preset_internal(&state, "natural".to_string()) {
                state.audio_engine.lock().update_config(preset.clone());
                let _ = state.save_user_config(&preset);
                println!("🌿 Preset loaded: Natural Voice");
            }
        }
        "preset_clear" => {
            if let Ok(preset) = load_preset_internal(&state, "clear".to_string()) {
                state.audio_engine.lock().update_config(preset.clone());
                let _ = state.save_user_config(&preset);
                println!("💎 Preset loaded: Crystal Clear");
            }
        }
        "preset_soft" => {
            if let Ok(preset) = load_preset_internal(&state, "soft".to_string()) {
                state.audio_engine.lock().update_config(preset.clone());
                let _ = state.save_user_config(&preset);
                println!("☁️ Preset loaded: Soft & Smooth");
            }
        }
        "preset_radio" => {
            if let Ok(preset) = load_preset_internal(&state, "radio".to_string()) {
                state.audio_engine.lock().update_config(preset.clone());
                let _ = state.save_user_config(&preset);
                println!("📻 Preset loaded: Radio Broadcast");
            }
        }
        "music_play" => {
            let engine = state.audio_engine.lock();
            let music_player = engine.get_music_player();
            if let Err(e) = music_player.play() {
                eprintln!("Failed to play music: {}", e);
            } else {
                println!("▶️ Music playing");
            }
        }
        "music_pause" => {
            let engine = state.audio_engine.lock();
            let music_player = engine.get_music_player();
            music_player.pause();
            println!("⏸️ Music paused");
        }
        "music_stop" => {
            let engine = state.audio_engine.lock();
            let music_player = engine.get_music_player();
            music_player.stop();
            println!("⏹️ Music stopped");
        }
        "music_load" => {
            println!("📁 Please use the main window to load music files");
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        "help_docs" => {
            println!("📖 Opening documentation...");
            // Open documentation URL or local help file
        }
        "help_about" => {
            println!("ℹ️ Unified Voice Mixer v1.0.0");
            println!("   Professional voice processing application");
        }
        "help_version" => {
            println!("🏷️ Version: 1.0.0");
            println!("   Build: Release");
        }
        "quit" => {
            println!("👋 Shutting down Unified Voice Mixer...");
            state.audio_engine.lock().stop();
            app.exit(0);
        }
        _ => {}
    }
}

// Helper function to load presets internally
fn load_preset_internal(state: &AppState, preset_name: String) -> Result<UnifiedConfig, String> {
    let presets = state.presets.lock();
    presets
        .get(&preset_name)
        .cloned()
        .ok_or_else(|| format!("Preset '{}' not found", preset_name))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let state =
                AppState::new().map_err(|e| format!("Failed to initialize app state: {}", e))?;
            app.manage(state);

            // Start device monitoring
            let app_handle = app.handle().clone();
            let state_ref = app.state::<AppState>();
            start_device_monitor(app_handle, state_ref);

            // Create system tray
            let menu = create_tray_menu(app.handle())?;
            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| handle_menu_event(app, event))
                .on_tray_icon_event(|tray, event| handle_tray_event(tray.app_handle(), event))
                .icon(app.default_window_icon().unwrap().clone())
                .build(app)?;

            // Handle window close event - hide instead of quit
            if let Some(window) = app.get_webview_window("main") {
                let window_clone = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        // Prevent closing, hide instead
                        api.prevent_close();
                        let _ = window_clone.hide();
                    }
                });
            }

            Ok(())
        })
        .on_menu_event(|app, event| handle_menu_event(app, event))
        .invoke_handler(tauri::generate_handler![
            is_vbcable_installed,
            install_vbcable,
            start_audio,
            stop_audio,
            is_audio_running,
            update_config,
            get_config,
            get_available_devices,
            set_input_device,
            set_output_device,
            load_preset,
            save_preset,
            list_presets,
            load_music,
            play_music,
            pause_music,
            stop_music,
            set_music_volume,
            is_music_playing,
            get_music_position,
            set_music_loop,
            start_voice_recording,
            stop_voice_recording,
            is_voice_recording,
            play_voice_recording,
            stop_voice_playback,
            is_voice_playing,
            get_voice_recording_info,
            save_voice_recording,
            clear_voice_recording,
            show_window,
            hide_window,
            start_device_monitoring,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
