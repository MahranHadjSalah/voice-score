use std::sync::{Arc, Mutex};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::fs;
use std::thread;
use std::time::Duration;
use serde::{Deserialize, Serialize};
use cpal::traits::{DeviceTrait, HostTrait};
use tauri::{AppHandle, Manager, State, Emitter};

use crate::audio_engine::{UnifiedAudioEngine, UnifiedConfig};

pub struct AppState {
    pub audio_engine: Arc<Mutex<UnifiedAudioEngine>>,
    pub presets: Arc<Mutex<HashMap<String, UnifiedConfig>>>,
    pub config_dir: PathBuf,
    pub device_monitor_active: Arc<Mutex<bool>>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct DeviceInfo {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct AvailableDevices {
    pub inputs: Vec<DeviceInfo>,
    pub outputs: Vec<DeviceInfo>,
}

impl AppState {
    pub fn new(config_dir: PathBuf) -> Result<Self, String> {
        let mut presets = HashMap::new();

        presets.insert(
            "natural".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: 2.0,
                eq_mid_gain: 0.0,
                eq_high_gain: 1.0,
                comp_enabled: true,
                comp_threshold: -24.0,
                comp_ratio: 1.8,
                comp_attack: 20.0,
                comp_release: 150.0,
                deesser_enabled: false,
                deesser_threshold: -16.0,
                deesser_frequency: 7000.0,
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 15.0,
                output_gain: 5.0,
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.12,
                music_voice_threshold: -40.0,
                music_attack_ms: 80.0,
                music_release_ms: 700.0,
            },
        );

        presets.insert(
            "clear".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: -5.0,
                eq_mid_gain: 5.0,
                eq_high_gain: 6.0,
                comp_enabled: true,
                comp_threshold: -16.0,
                comp_ratio: 4.0,
                comp_attack: 3.0,
                comp_release: 40.0,
                deesser_enabled: true,
                deesser_threshold: -14.0,
                deesser_frequency: 8000.0,
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 5.0,
                output_gain: 9.0,
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.10,
                music_voice_threshold: -35.0,
                music_attack_ms: 50.0,
                music_release_ms: 500.0,
            },
        );

        presets.insert(
            "soft".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: 6.0,
                eq_mid_gain: -2.0,
                eq_high_gain: -6.0,
                comp_enabled: true,
                comp_threshold: -28.0,
                comp_ratio: 6.0,
                comp_attack: 25.0,
                comp_release: 250.0,
                deesser_enabled: true,
                deesser_threshold: -12.0,
                deesser_frequency: 6000.0,
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 20.0,
                output_gain: 4.0,
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.20,
                music_voice_threshold: -45.0,
                music_attack_ms: 120.0,
                music_release_ms: 1200.0,
            },
        );

        presets.insert(
            "radio".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: false,
                mixer_enabled: true,
                eq_enabled: true,
                eq_low_gain: -8.0,
                eq_mid_gain: 7.0,
                eq_high_gain: 3.0,
                comp_enabled: true,
                comp_threshold: -12.0,
                comp_ratio: 8.0,
                comp_attack: 1.0,
                comp_release: 25.0,
                deesser_enabled: true,
                deesser_threshold: -10.0,
                deesser_frequency: 7500.0,
                limiter_enabled: true,
                limiter_threshold: -0.3,
                limiter_release: 3.0,
                output_gain: 10.0,
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.05,
                music_voice_threshold: -30.0,
                music_attack_ms: 20.0,
                music_release_ms: 200.0,
            },
        );

        presets.insert(
            "ultra_clean".to_string(),
            UnifiedConfig {
                noise_suppression_enabled: true,
                mixer_enabled: true,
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
                deesser_threshold: -13.0,
                deesser_frequency: 7000.0,
                limiter_enabled: true,
                limiter_threshold: -0.5,
                limiter_release: 5.0,
                output_gain: 8.0,
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.0,
                music_voice_threshold: -50.0,
                music_attack_ms: 20.0,
                music_release_ms: 900.0,
            },
        );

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
                deesser_threshold: -11.0,
                deesser_frequency: 7500.0,
                limiter_enabled: true,
                limiter_threshold: -0.3,
                limiter_release: 3.0,
                output_gain: 9.0,
                pitch_shift: 0.0,
                music_ducking_enabled: true,
                music_base_volume: 1.0,
                music_duck_amount: 0.05,
                music_voice_threshold: -35.0,
                music_attack_ms: 20.0,
                music_release_ms: 200.0,
            },
        );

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
                deesser_threshold: -12.0,
                deesser_frequency: 8000.0,
                limiter_enabled: true,
                limiter_threshold: -0.3,
                limiter_release: 3.0,
                output_gain: 10.0,
                pitch_shift: 0.0,
                music_ducking_enabled: false,
                music_base_volume: 1.0,
                music_duck_amount: 0.0,
                music_voice_threshold: -50.0,
                music_attack_ms: 50.0,
                music_release_ms: 500.0,
            },
        );

        let audio_engine = UnifiedAudioEngine::new()?;

        Ok(Self {
            audio_engine: Arc::new(Mutex::new(audio_engine)),
            presets: Arc::new(Mutex::new(presets)),
            config_dir,
            device_monitor_active: Arc::new(Mutex::new(false)),
        })
    }

    pub fn save_user_config(&self, config: &UnifiedConfig) -> Result<(), String> {
        let config_path = self.config_dir.join("user_config.json");
        let json = serde_json::to_string_pretty(config)
            .map_err(|e| format!("Failed to serialize config: {}", e))?;
        fs::write(config_path, json).map_err(|e| format!("Failed to write config: {}", e))?;
        Ok(())
    }
}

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
        .filter_map(|(i, device)| {
            device.name().ok().map(|name| DeviceInfo {
                id: format!("input_{}", i),
                name,
            })
        })
        .collect();

    let outputs: Vec<DeviceInfo> = output_devices
        .enumerate()
        .filter_map(|(i, device)| {
            device.name().ok().map(|name| DeviceInfo {
                id: format!("output_{}", i),
                name,
            })
        })
        .collect();

    Ok(AvailableDevices { inputs, outputs })
}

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

fn start_device_monitor(app_handle: AppHandle, state: State<'_, AppState>) {
    let mut is_active = state.device_monitor_active.lock().unwrap();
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
            thread::sleep(Duration::from_secs(2));

            if let Ok(current_devices) = get_current_device_snapshot() {
                let changed = match &previous_devices {
                    Some(prev) => {
                        prev.inputs.len() != current_devices.inputs.len()
                            || prev.outputs.len() != current_devices.outputs.len()
                            || !devices_match(&prev.inputs, &current_devices.inputs)
                            || !devices_match(&prev.outputs, &current_devices.outputs)
                    }
                    None => true,
                };

                if changed {
                    println!("🔄 Audio devices changed! Notifying frontend...");
                    let _ = app_handle.emit("devices-changed", current_devices.clone());
                    previous_devices = Some(current_devices);
                }
            }
        }
    });
}

// -------------------- Tauri Commands --------------------

#[tauri::command]
pub fn start_audio(state: State<'_, AppState>) -> Result<(), String> {
    state.audio_engine.lock().unwrap().start()
}

#[tauri::command]
pub fn stop_audio(state: State<'_, AppState>) -> Result<(), String> {
    state.audio_engine.lock().unwrap().stop();
    Ok(())
}

#[tauri::command]
pub fn is_audio_running(state: State<'_, AppState>) -> bool {
    state.audio_engine.lock().unwrap().is_running()
}

#[tauri::command]
pub fn update_config(state: State<'_, AppState>, config: UnifiedConfig) -> Result<(), String> {
    state.audio_engine.lock().unwrap().update_config(config.clone());
    state.save_user_config(&config)?;
    Ok(())
}

#[tauri::command]
pub fn get_config(state: State<'_, AppState>) -> UnifiedConfig {
    state.audio_engine.lock().unwrap().get_config()
}

#[tauri::command]
pub fn get_available_devices(state: State<'_, AppState>) -> Result<AvailableDevices, String> {
    let (inputs, outputs) = state.audio_engine.lock().unwrap().get_available_devices()?;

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
pub fn set_input_device(state: State<'_, AppState>, device_name: String) -> Result<(), String> {
    state
        .audio_engine
        .lock()
        .unwrap()
        .set_selected_input(Some(device_name));
    Ok(())
}

#[tauri::command]
pub fn set_output_device(state: State<'_, AppState>, device_name: String) -> Result<(), String> {
    state
        .audio_engine
        .lock()
        .unwrap()
        .set_selected_output(Some(device_name));
    Ok(())
}

#[tauri::command]
pub fn load_preset(state: State<'_, AppState>, preset_name: String) -> Result<UnifiedConfig, String> {
    let presets = state.presets.lock().unwrap();
    let config = presets
        .get(&preset_name)
        .cloned()
        .ok_or_else(|| format!("Preset '{}' not found", preset_name))?;
    Ok(config)
}

#[tauri::command]
pub fn save_preset(
    state: State<'_, AppState>,
    preset_name: String,
    config: UnifiedConfig,
) -> Result<(), String> {
    let mut presets = state.presets.lock().unwrap();
    presets.insert(preset_name.clone(), config.clone());

    let preset_path = state.config_dir.join(format!("{}.json", preset_name));
    let json = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize preset: {}", e))?;
    fs::write(preset_path, json).map_err(|e| format!("Failed to write preset: {}", e))?;

    Ok(())
}

#[tauri::command]
pub fn list_presets(state: State<'_, AppState>) -> Vec<String> {
    let presets = state.presets.lock().unwrap();
    presets.keys().cloned().collect()
}

// -------------------- Music Player Commands --------------------

#[tauri::command]
pub fn load_music(state: State<'_, AppState>, file_path: String) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.load(&file_path)
}

#[tauri::command]
pub fn play_music(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.play()
}

#[tauri::command]
pub fn pause_music(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.pause();
    Ok(())
}

#[tauri::command]
pub fn stop_music(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.stop();
    Ok(())
}

#[tauri::command]
pub fn set_music_volume(state: State<'_, AppState>, volume: f32) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.set_volume(volume);
    Ok(())
}

#[tauri::command]
pub fn is_music_playing(state: State<'_, AppState>) -> bool {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.is_playing()
}

#[tauri::command]
pub fn get_music_position(state: State<'_, AppState>) -> f32 {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.get_position()
}

#[tauri::command]
pub fn set_music_loop(state: State<'_, AppState>, looping: bool) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let music_player = engine.get_music_player();
    music_player.set_loop(looping);
    Ok(())
}

// -------------------- Voice Recorder Commands --------------------

#[tauri::command]
pub fn start_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.start_recording();
    Ok(())
}

#[tauri::command]
pub fn stop_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.stop_recording();
    Ok(())
}

#[tauri::command]
pub fn is_voice_recording(state: State<'_, AppState>) -> bool {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.is_recording()
}

#[tauri::command]
pub fn play_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.start_playback()
}

#[tauri::command]
pub fn stop_voice_playback(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.stop_playback();
    Ok(())
}

#[tauri::command]
pub fn is_voice_playing(state: State<'_, AppState>) -> bool {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.is_playing()
}

#[tauri::command]
pub fn get_voice_recording_info(state: State<'_, AppState>) -> (usize, u32, f32) {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.get_info()
}

#[tauri::command]
pub fn save_voice_recording(state: State<'_, AppState>, file_path: String) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.save_to_wav(Path::new(&file_path))
}

#[tauri::command]
pub fn clear_voice_recording(state: State<'_, AppState>) -> Result<(), String> {
    let engine = state.audio_engine.lock().unwrap();
    let recorder = engine.get_voice_recorder();
    recorder.clear();
    Ok(())
}

#[tauri::command]
pub fn start_device_monitoring(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    start_device_monitor(app, state);
    Ok(())
}

fn vbcable_name_match(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.contains("cable")
        || lower.contains("vb-audio")
        || lower.contains("vb audio")
        || lower.contains("vbaudio")
}

fn cpal_finds_vbcable() -> bool {
    let host = cpal::default_host();

    if let Ok(devices) = host.output_devices() {
        for device in devices {
            if let Ok(name) = device.name() {
                println!("  cpal OUTPUT: '{}'", name);
                if vbcable_name_match(&name) {
                    println!("  >>> VB-Cable FOUND via cpal output: {}", name);
                    return true;
                }
            }
        }
    } else {
        println!("  cpal output_devices() returned Err");
    }

    if let Ok(devices) = host.input_devices() {
        for device in devices {
            if let Ok(name) = device.name() {
                println!("  cpal INPUT: '{}'", name);
                if vbcable_name_match(&name) {
                    println!("  >>> VB-Cable FOUND via cpal input: {}", name);
                    return true;
                }
            }
        }
    } else {
        println!("  cpal input_devices() returned Err");
    }

    false
}

#[cfg(target_os = "windows")]
fn powershell_finds_vbcable() -> bool {
    use std::os::windows::process::CommandExt;
    // CreateNoWindow flag so the console doesn't flash.
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    // 1) Audio endpoints via MMDeviceAPI (covers Playback + Recording).
    //    Get-PnpDevice -Class AudioEndpoint lists both render and capture endpoints by FriendlyName.
    let endpoint_script = "Get-PnpDevice -Class AudioEndpoint -Status OK -ErrorAction SilentlyContinue \
        | Where-Object { $_.FriendlyName -match 'CABLE|VB-?Audio' } \
        | Select-Object -First 1 -ExpandProperty FriendlyName";

    if let Ok(output) = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", endpoint_script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        let text = String::from_utf8_lossy(&output.stdout);
        let trimmed = text.trim();
        if !trimmed.is_empty() {
            println!("  >>> VB-Cable FOUND via PowerShell AudioEndpoint: {}", trimmed);
            return true;
        }
    }

    // 2) Win32_SoundDevice (legacy / driver level).
    let sound_script = "Get-CimInstance Win32_SoundDevice -ErrorAction SilentlyContinue \
        | Where-Object { $_.Name -match 'CABLE|VB-?Audio' -or $_.Manufacturer -match 'VB-?Audio' } \
        | Select-Object -First 1 -ExpandProperty Name";

    if let Ok(output) = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", sound_script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        let text = String::from_utf8_lossy(&output.stdout);
        let trimmed = text.trim();
        if !trimmed.is_empty() {
            println!("  >>> VB-Cable FOUND via PowerShell Win32_SoundDevice: {}", trimmed);
            return true;
        }
    }

    // 3) Driver service registry key (kernel driver name VBAudioVACWDM).
    let service_script = "if (Test-Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\VBAudioVACWDM') { 'yes' }";
    if let Ok(output) = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", service_script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        let text = String::from_utf8_lossy(&output.stdout);
        if text.trim() == "yes" {
            println!("  >>> VB-Cable FOUND via registry service VBAudioVACWDM");
            return true;
        }
    }

    false
}

#[cfg(not(target_os = "windows"))]
fn powershell_finds_vbcable() -> bool {
    false
}

#[tauri::command]
pub fn is_vbcable_installed() -> bool {
    println!("=== VB-Cable detection: scanning all devices ===");

    if cpal_finds_vbcable() {
        return true;
    }
    println!("  cpal did not find VB-Cable; trying Windows fallbacks...");

    if powershell_finds_vbcable() {
        return true;
    }

    println!("  >>> VB-Cable NOT FOUND by any method");
    false
}

#[tauri::command]
pub fn install_vbcable(app: AppHandle) -> Result<(), String> {
    use std::os::windows::process::CommandExt;

    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("Failed to get resource dir: {}", e))?;

    // Find the VBCable folder in resources
    let vbcable_candidates = [
        resource_dir.join("resources").join("VBCable"),
        resource_dir.join("VBCable"),
    ];

    let vbcable_dir = vbcable_candidates
        .iter()
        .find(|p| p.is_dir())
        .ok_or_else(|| {
            format!(
                "VB-Cable driver folder not found. Searched:\n{}",
                vbcable_candidates
                    .iter()
                    .map(|p| format!("  - {}", p.display()))
                    .collect::<Vec<_>>()
                    .join("\n")
            )
        })?;

    // Copy the entire driver pack to temp so the installer finds its .inf/.sys/.cat files
    let temp_dir = std::env::temp_dir().join("vbcable_install");
    if temp_dir.exists() {
        let _ = fs::remove_dir_all(&temp_dir);
    }
    fs::create_dir_all(&temp_dir)
        .map_err(|e| format!("Failed to create temp dir: {}", e))?;

    for entry in fs::read_dir(vbcable_dir).map_err(|e| format!("Failed to read VBCable dir: {}", e))? {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let dest = temp_dir.join(entry.file_name());
        fs::copy(entry.path(), &dest)
            .map_err(|e| format!("Failed to copy {}: {}", entry.file_name().to_string_lossy(), e))?;
    }

    let installer = temp_dir.join("VBCABLE_Setup_x64.exe");
    if !installer.exists() {
        let _ = fs::remove_dir_all(&temp_dir);
        return Err("VBCABLE_Setup_x64.exe not found in driver pack".to_string());
    }

    let installer_str = installer
        .to_str()
        .ok_or("Invalid path encoding")?
        .to_string();

    println!("Running VB-Cable installer from: {}", installer_str);

    let status = std::process::Command::new("powershell")
        .args([
            "-NoProfile",
            "-Command",
            &format!(
                "Start-Process -FilePath '{}' -Verb RunAs -Wait",
                installer_str.replace('\'', "''")
            ),
        ])
        .creation_flags(0x08000000)
        .status()
        .map_err(|e| format!("Failed to launch VB-Cable installer: {}", e))?;

    // Clean up temp files
    let _ = fs::remove_dir_all(&temp_dir);

    if status.success() {
        Ok(())
    } else {
        Err("VB-Cable installer exited with an error".to_string())
    }
}
