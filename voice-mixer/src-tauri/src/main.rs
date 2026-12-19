#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;
mod local_stt;
mod audio_engine;
mod dsp_processor;
mod music_player;
mod noise_suppressor;
mod voice_recorder;
mod audio_commands;

use tauri::{Manager, WindowEvent};
use audio_commands::AppState;
use audio_engine::UnifiedConfig;

fn build_tray() {}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let config_dir = app.path().app_config_dir().map_err(|e| {
                tauri::Error::Io(std::io::Error::new(std::io::ErrorKind::NotFound, format!("Cannot find config directory: {}", e)))
            })?;
            std::fs::create_dir_all(&config_dir).map_err(|e| {
                tauri::Error::Io(std::io::Error::new(std::io::ErrorKind::Other, format!("Failed to create config directory: {}", e)))
            })?;

            let state = AppState::new(config_dir).map_err(|e| {
                tauri::Error::Io(std::io::Error::new(std::io::ErrorKind::Other, format!("Failed to initialize app state: {}", e)))
            })?;

            // Load saved config on startup
            {
                let config_path = state.config_dir.join("user_config.json");
                if let Ok(content) = std::fs::read_to_string(&config_path) {
                    if let Ok(saved_config) = serde_json::from_str::<UnifiedConfig>(&content) {
                        state.audio_engine.lock().unwrap().update_config(saved_config);
                        println!("✅ Restored saved config from disk");
                    }
                }
            }

            app.manage(state);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            audio::list_audio_devices,
            audio::start_recording,
            audio::stop_recording,
            audio::get_audio_level,
            local_stt::start_local_stt,
            local_stt::stop_local_stt,
            // Audio engine commands
            audio_commands::start_audio,
            audio_commands::stop_audio,
            audio_commands::is_audio_running,
            audio_commands::update_config,
            audio_commands::get_config,
            audio_commands::get_available_devices,
            audio_commands::set_input_device,
            audio_commands::set_output_device,
            audio_commands::load_preset,
            audio_commands::save_preset,
            audio_commands::list_presets,
            audio_commands::load_music,
            audio_commands::play_music,
            audio_commands::pause_music,
            audio_commands::stop_music,
            audio_commands::set_music_volume,
            audio_commands::is_music_playing,
            audio_commands::get_music_position,
            audio_commands::set_music_loop,
            audio_commands::start_voice_recording,
            audio_commands::stop_voice_recording,
            audio_commands::is_voice_recording,
            audio_commands::play_voice_recording,
            audio_commands::stop_voice_playback,
            audio_commands::is_voice_playing,
            audio_commands::get_voice_recording_info,
            audio_commands::save_voice_recording,
            audio_commands::clear_voice_recording,
            audio_commands::start_device_monitoring,
            audio_commands::is_vbcable_installed,
            audio_commands::install_vbcable,
        ])
        .on_window_event(|_window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                _window.hide().unwrap();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running voice mixer");
}
