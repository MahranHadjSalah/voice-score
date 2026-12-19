use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{Device, Host, StreamConfig};
use crossbeam_channel::bounded;
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::thread;

// Import from sibling modules
use crate::dsp_processor::DspProcessor;
use crate::music_player::MusicPlayer;
use crate::noise_suppressor::NoiseSuppressionService;
use crate::voice_recorder::VoiceRecorder;

pub struct UnifiedAudioEngine {
    config: Arc<RwLock<UnifiedConfig>>,
    is_running: Arc<RwLock<bool>>,
    stop_signal: Option<crossbeam_channel::Sender<()>>,
    music_player: Arc<MusicPlayer>,
    selected_input: Arc<RwLock<Option<String>>>,
    selected_output: Arc<RwLock<Option<String>>>,
    voice_recorder: Arc<VoiceRecorder>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UnifiedConfig {
    // Global settings
    pub noise_suppression_enabled: bool,
    pub mixer_enabled: bool,

    // DSP Config
    pub eq_enabled: bool,
    pub eq_low_gain: f32,
    pub eq_mid_gain: f32,
    pub eq_high_gain: f32,

    pub comp_enabled: bool,
    pub comp_threshold: f32,
    pub comp_ratio: f32,
    pub comp_attack: f32,
    pub comp_release: f32,

    pub deesser_enabled: bool,
    pub deesser_threshold: f32,
    pub deesser_frequency: f32,

    pub limiter_enabled: bool,
    pub limiter_threshold: f32,
    pub limiter_release: f32,

    pub output_gain: f32,
    pub pitch_shift: f32,

    // 🎵 Music Auto-Ducking Settings
    pub music_ducking_enabled: bool,
    pub music_base_volume: f32,
    pub music_duck_amount: f32,
    pub music_voice_threshold: f32,
    pub music_attack_ms: f32,
    pub music_release_ms: f32,
}

impl Default for UnifiedConfig {
    fn default() -> Self {
        Self {
            noise_suppression_enabled: false,
            // FIXED: mixer was false by default — voice went through completely raw
            // at mic level with no gain, EQ, or any processing whatsoever.
            mixer_enabled: true,

            eq_enabled: true,
            eq_low_gain: 0.0,
            eq_mid_gain: 0.0,
            eq_high_gain: 0.0,

            comp_enabled: true,
            comp_threshold: -18.0, // was -20, slightly higher so it doesn't over-compress
            comp_ratio: 2.5,       // was 3.0, gentler ratio for natural sound
            comp_attack: 10.0,     // was 5.0, slower attack preserves voice transients
            comp_release: 80.0,    // was 50.0, longer release is more natural

            deesser_enabled: true,
            // FIXED: -30dB threshold fires on ALL normal speech (typically -20 to -30 dBFS).
            // Raised to -16dB so it only catches harsh sibilant peaks.
            deesser_threshold: -16.0,
            deesser_frequency: 7000.0,

            limiter_enabled: true,
            // FIXED: -1.0dB threshold = 0.891 linear. The limiter was firing constantly
            // on normal voice and capping everything. -0.5dB is a true safety ceiling.
            limiter_threshold: -0.5,
            limiter_release: 10.0,

            // FIXED: 0.0dB output_gain = 1.0x (unity). Microphones typically deliver
            // -20 to -40 dBFS. +6dB gives clearly audible voice right out of the box.
            output_gain: 6.0,
            pitch_shift: 0.0,

            // Music ducking — controls how much music drops when voice is detected.
            // music_duck_amount = the gain the music drops TO during speech.
            //   0.0 = complete silence while talking
            //   0.15 = drops to 15% volume while talking (recommended)
            //   1.0 = no ducking at all
            // music_base_volume is kept for config compatibility but no longer used
            // in the mix path — the MusicPlayer's own volume slider is the sole control.
            music_ducking_enabled: true,
            music_base_volume: 1.0, // unused in mix, kept for serialization compat
            music_duck_amount: 0.15, // duck to 15% while talking — strong but audible
            music_voice_threshold: -38.0, // trigger at -38 dBFS — catches normal speech
            music_attack_ms: 80.0,  // 80ms to duck — smooth, not jarring
            music_release_ms: 600.0, // 600ms to restore — music comes back naturally
        }
    }
}

// Simple resampler
struct SimpleResampler {
    input_rate: f32,
    output_rate: f32,
    buffer: Vec<f32>,
    position: f32,
}

impl SimpleResampler {
    fn new(input_rate: u32, output_rate: u32) -> Self {
        Self {
            input_rate: input_rate as f32,
            output_rate: output_rate as f32,
            buffer: Vec::new(),
            position: 0.0,
        }
    }

    fn resample(&mut self, input: &[f32]) -> Vec<f32> {
        if (self.input_rate - self.output_rate).abs() < 1.0 {
            return input.to_vec();
        }

        self.buffer.extend_from_slice(input);
        let ratio = self.input_rate / self.output_rate;
        let mut output = Vec::new();

        while self.position + 1.0 < self.buffer.len() as f32 {
            let idx = self.position as usize;
            let frac = self.position - idx as f32;
            if idx + 1 < self.buffer.len() {
                let sample = self.buffer[idx] * (1.0 - frac) + self.buffer[idx + 1] * frac;
                output.push(sample);
            }
            self.position += ratio;
        }

        let consumed = self.position as usize;
        if consumed > 0 && consumed < self.buffer.len() {
            self.buffer.drain(..consumed);
            self.position -= consumed as f32;
        }
        output
    }
}

// Voice Activity Detector — processes PER SAMPLE to avoid zipper noise.
// The old version computed one gain value per buffer and applied it as a jump,
// which caused audible clicks/zips every time you started or stopped talking.
struct VoiceActivityDetector {
    envelope: f32,
    current_gain: f32,
    voice_active: bool,
    hold_samples: usize,
}

impl VoiceActivityDetector {
    fn new() -> Self {
        Self {
            envelope: 0.0,
            current_gain: 1.0,
            voice_active: false,
            hold_samples: 0,
        }
    }

    // Returns per-sample coefficients so the caller can apply them sample-by-sample.
    fn get_sample_coeffs(
        &self,
        config: &UnifiedConfig,
        sample_rate: f32,
    ) -> (f32, f32, f32, f32, f32, f32, usize) {
        let env_attack = (-1.0 / (config.music_attack_ms * 0.001 * sample_rate)).exp();
        let env_release = (-1.0 / (config.music_release_ms * 0.001 * sample_rate)).exp();
        // Gain smoothing: fast attack, slower release to avoid music fluttering.
        let gain_attack = (-1.0 / (2.0 * 0.001 * sample_rate)).exp();
        let gain_release = (-1.0 / (180.0 * 0.001 * sample_rate)).exp();
        let open_threshold = 10_f32.powf(config.music_voice_threshold / 20.0);
        let hold_threshold = open_threshold * 0.6;
        let hold_samples = (0.18 * sample_rate) as usize;
        (
            env_attack,
            env_release,
            gain_attack,
            gain_release,
            open_threshold,
            hold_threshold,
            hold_samples,
        )
    }

    // Process one voice sample, return instantaneous music duck gain.
    fn process_sample(
        &mut self,
        voice_sample: f32,
        config: &UnifiedConfig,
        env_attack: f32,
        env_release: f32,
        gain_attack: f32,
        gain_release: f32,
        open_threshold: f32,
        hold_threshold: f32,
        hold_samples: usize,
    ) -> f32 {
        if !config.music_ducking_enabled {
            self.current_gain = 1.0;
            self.voice_active = false;
            self.hold_samples = 0;
            return 1.0;
        }
        let abs_s = voice_sample.abs();
        if abs_s > self.envelope {
            self.envelope = env_attack * self.envelope + (1.0 - env_attack) * abs_s;
        } else {
            self.envelope = env_release * self.envelope + (1.0 - env_release) * abs_s;
        }

        if self.envelope > open_threshold {
            self.voice_active = true;
            self.hold_samples = hold_samples;
        } else if self.voice_active {
            if self.envelope > hold_threshold {
                self.hold_samples = hold_samples;
            } else if self.hold_samples > 0 {
                self.hold_samples -= 1;
            } else {
                self.voice_active = false;
            }
        }

        let target = if self.voice_active {
            config.music_duck_amount.clamp(0.0, 1.0)
        } else {
            1.0
        };
        // Per-sample gain smoothing eliminates zipper noise completely
        if target < self.current_gain {
            self.current_gain = gain_attack * self.current_gain + (1.0 - gain_attack) * target;
        } else {
            self.current_gain = gain_release * self.current_gain + (1.0 - gain_release) * target;
        }
        self.current_gain.clamp(0.0, 1.0)
    }
}

impl UnifiedAudioEngine {
    pub fn new() -> Result<Self, String> {
        Ok(Self {
            config: Arc::new(RwLock::new(UnifiedConfig::default())),
            is_running: Arc::new(RwLock::new(false)),
            stop_signal: None,
            music_player: Arc::new(MusicPlayer::new()),
            selected_input: Arc::new(RwLock::new(None)),
            selected_output: Arc::new(RwLock::new(None)),
            voice_recorder: Arc::new(VoiceRecorder::new(48000, 60)), // 60 seconds max
        })
    }

    pub fn get_music_player(&self) -> Arc<MusicPlayer> {
        Arc::clone(&self.music_player)
    }

    pub fn get_voice_recorder(&self) -> Arc<VoiceRecorder> {
        Arc::clone(&self.voice_recorder)
    }

    pub fn set_selected_input(&self, device_name: Option<String>) {
        *self.selected_input.write() = device_name;
    }

    pub fn set_selected_output(&self, device_name: Option<String>) {
        *self.selected_output.write() = device_name;
    }

    pub fn start(&mut self) -> Result<(), String> {
        if *self.is_running.read() {
            return Ok(());
        }

        let host = cpal::default_host();

        println!("=== Available Input Devices ===");
        if let Ok(devices) = host.input_devices() {
            for device in devices {
                if let Ok(name) = device.name() {
                    println!("Input: {}", name);
                }
            }
        }

        println!("=== Available Output Devices ===");
        if let Ok(devices) = host.output_devices() {
            for device in devices {
                if let Ok(name) = device.name() {
                    println!("Output: {}", name);
                }
            }
        }

        let input_device = self.find_input_device(&host)?;
        let output_device = self.find_output_device(&host)?;

        let input_default_config = input_device
            .default_input_config()
            .map_err(|e| format!("Failed to get input config: {}", e))?;

        println!("Input device config: {:?}", input_default_config);

        let output_default_config = output_device
            .default_output_config()
            .map_err(|e| format!("Failed to get output config: {}", e))?;

        println!("Output device config: {:?}", output_default_config);

        let input_config: StreamConfig = input_default_config.into();
        let output_config: StreamConfig = output_default_config.into();

        println!(
            "Input: {} Hz, {} channels",
            input_config.sample_rate.0, input_config.channels
        );
        println!(
            "Output: {} Hz, {} channels",
            output_config.sample_rate.0, output_config.channels
        );

        let (audio_tx, audio_rx) = bounded::<Vec<f32>>(64); // was 10 — too small, caused frame drops
        let (stop_tx, stop_rx) = bounded::<()>(1);

        let config_clone = Arc::clone(&self.config);

        let sr_in = input_config.sample_rate.0;
        let sr_out = output_config.sample_rate.0;

        let input_channels = input_config.channels as usize;
        let output_channels = output_config.channels as usize;

        let music_player = Arc::clone(&self.music_player);
        let voice_recorder = Arc::clone(&self.voice_recorder);

        thread::spawn(move || {
            let mut noise_suppressor = NoiseSuppressionService::new(sr_in);
            let mut dsp_processor = DspProcessor::new(48000.0);
            let mut input_to_48k = SimpleResampler::new(sr_in, 48000);
            let mut output_resampler = SimpleResampler::new(48000, sr_out);
            let mut vad = VoiceActivityDetector::new();
            let mut jitter_buf: Vec<f32> = Vec::with_capacity(48000);

            let input_stream = match input_device.build_input_stream(
                &input_config,
                move |data: &[f32], _: &_| {
                    let _ = audio_tx.try_send(data.to_vec());
                },
                |err| eprintln!("Input stream error: {}", err),
                None,
            ) {
                Ok(stream) => stream,
                Err(e) => {
                    eprintln!("❌ Failed to build input stream: {}", e);
                    return;
                }
            };

            let output_stream = match output_device.build_output_stream(
                &output_config,
                move |data: &mut [f32], _: &_| {
                    let cfg = config_clone.read().clone();

                        // Drain ALL available input frames into the jitter buffer first.
                        // This decouples input timing from output timing entirely.
                        while let Ok(input_data) = audio_rx.try_recv() {
                            // --- STAGE 1: down-mix to mono ---
                            let mono_input: Vec<f32> = if input_channels == 2 {
                                input_data
                                    .chunks(2)
                                    .map(|ch| (ch[0] + ch[1]) * 0.5)
                                    .collect()
                            } else {
                                input_data.iter().step_by(input_channels).copied().collect()
                            };

                            // --- STAGE 2: noise suppression / resample to 48 kHz ---
                            let audio_48k = if cfg.noise_suppression_enabled {
                                noise_suppressor.process(&mono_input)
                            } else if sr_in != 48000 {
                                input_to_48k.resample(&mono_input)
                            } else {
                                mono_input
                            };

                            if audio_48k.is_empty() {
                                continue;
                            }

                            // --- STAGE 3: DSP chain ---
                            let processed_48k = {
                                let mut buf = vec![0.0f32; audio_48k.len()];
                                if cfg.mixer_enabled {
                                    dsp_processor.process(&audio_48k, &mut buf, &cfg);
                                } else {
                                    let g = db_to_linear(cfg.output_gain);
                                    for (o, s) in buf.iter_mut().zip(audio_48k.iter()) {
                                        *o = s * g;
                                    }
                                }
                                buf
                            };

                            // Push into jitter buffer
                            jitter_buf.extend_from_slice(&processed_48k);

                            // Cap jitter buffer at 500ms to prevent unbounded growth
                            let max_samples = (48000.0 * 0.5) as usize;
                            if jitter_buf.len() > max_samples {
                                let drain_count = jitter_buf.len() - max_samples;
                                jitter_buf.drain(..drain_count);
                            }
                        }

                        // How many mono-48k samples we need for this output callback
                        let output_frames = data.len() / output_channels;
                        let needed_mono_48k = if sr_out != 48000 {
                            // We'll resample later; estimate input frames needed
                            (output_frames as f64 * sr_out as f64 / 48000.0).ceil() as usize + 2
                        } else {
                            output_frames
                        };

                        // Check if playback is active - if so, use playback instead of jitter buffer
                        let mut mono_48k: Vec<f32> = if voice_recorder.is_playing() {
                            // PLAYBACK MODE: Pull from recorder, not jitter buffer
                            let (playback_samples, _still_playing) =
                                voice_recorder.pull_playback(needed_mono_48k);
                            playback_samples
                        } else {
                            // LIVE MODE: Pull from jitter buffer as normal
                            if jitter_buf.len() >= needed_mono_48k {
                                jitter_buf.drain(..needed_mono_48k).collect()
                            } else {
                                // Not enough voice data: use what we have + silence padding
                                let mut v: Vec<f32> = jitter_buf.drain(..).collect();
                                v.resize(needed_mono_48k, 0.0);
                                v
                            }
                        };

                        // --- STAGE 4: Mix music AFTER voice processing, with per-sample VAD ducking ---
                        //
                        // Architecture:
                        //   • Music volume is controlled ONLY by MusicPlayer::set_volume() (the UI slider).
                        //     cfg.music_base_volume is intentionally NOT applied here — it would double-stack
                        //     with the player's own volume and make them fight each other.
                        //   • cfg.music_duck_amount is the gain the music drops TO when voice is detected.
                        //     e.g. 0.15 = duck to 15% of player volume while talking.
                        //     When silent, music plays at full player volume (duck gain = 1.0).
                        //   • Voice output gain and music volume are completely independent controls.
                        //   • Music is added here, AFTER NS + DSP chain — it is never sent through
                        //     noise suppression or the vocal EQ/compressor.
                        //
                        // Only mix music in live mode, not during voice playback
                        if music_player.is_playing() && !voice_recorder.is_playing() {
                            // Pull exactly the mono 48k frames we need (MusicPlayer applies its own volume)
                            let music_48k = music_player.pull_audio(mono_48k.len(), 1, 48000);

                            // Pre-compute per-sample VAD coefficients once per buffer (cheap)
                            let (ea, er, ga, gr, open_thr, hold_thr, hold_samples) =
                                vad.get_sample_coeffs(&cfg, 48000.0);

                            for (i, voice_s) in mono_48k.iter_mut().enumerate() {
                                // duck_gain smoothly transitions:
                                //   - When voice detected:   duck_gain → cfg.music_duck_amount  (quiet)
                                //   - When silent:           duck_gain → 1.0                    (full volume)
                                let duck_gain = vad.process_sample(
                                    *voice_s,
                                    &cfg,
                                    ea,
                                    er,
                                    ga,
                                    gr,
                                    open_thr,
                                    hold_thr,
                                    hold_samples,
                                );

                                // music_48k already has the player's own volume baked in.
                                // duck_gain is the only additional multiplier needed.
                                let music_s = *music_48k.get(i).unwrap_or(&0.0) * duck_gain;

                                // Mix voice + music. Give each 85% headroom so their peaks
                                // can coexist without hard clipping at the sum stage.
                                *voice_s = (*voice_s * 0.85 + music_s * 0.85).clamp(-1.0, 1.0);
                            }
                        }

                        // --- RECORDING: Capture the final processed+mixed signal ---
                        // Only record if we're in live mode, not during playback
                        if !voice_recorder.is_playing() {
                            voice_recorder.push_samples(&mono_48k);
                        }

                        // --- STAGE 5: Resample to output rate ---
                        let resampled: Vec<f32> = if sr_out != 48000 {
                            output_resampler.resample(&mono_48k)
                        } else {
                            mono_48k
                        };

                        // --- STAGE 6: Expand to output channels and write ---
                        let needed_out = data.len();
                        let mut out_pos = 0usize;
                        for &s in resampled.iter() {
                            let s = s.clamp(-1.0, 1.0);
                            for _ in 0..output_channels {
                                if out_pos < needed_out {
                                    data[out_pos] = s;
                                    out_pos += 1;
                                }
                            }
                        }
                        // Fill any remaining with silence (only happens during warm-up)
                        if out_pos < needed_out {
                            data[out_pos..].fill(0.0);
                        }
                    },
                    |err| eprintln!("Output stream error: {}", err),
                    None,
                ) {
                Ok(stream) => stream,
                Err(e) => {
                    eprintln!("❌ Failed to build output stream: {}", e);
                    return;
                }
            };

            if let Err(e) = input_stream.play() {
                eprintln!("❌ Failed to play input stream: {}", e);
                return;
            }
            if let Err(e) = output_stream.play() {
                eprintln!("❌ Failed to play output stream: {}", e);
                return;
            }

            println!("✅ Unified Audio Engine started!");
            println!(
                "   Flow: Input → Jitter Buffer → [NS] → [DSP] → [Music+Duck/Sample] → Output"
            );

            let _ = stop_rx.recv();
            println!("Audio engine stopped");
        });

        self.stop_signal = Some(stop_tx);
        *self.is_running.write() = true;

        Ok(())
    }

    pub fn stop(&mut self) {
        if let Some(stop_tx) = self.stop_signal.take() {
            let _ = stop_tx.send(());
        }
        *self.is_running.write() = false;
    }

    pub fn update_config(&self, config: UnifiedConfig) {
        *self.config.write() = config;
    }

    pub fn get_config(&self) -> UnifiedConfig {
        self.config.read().clone()
    }

    pub fn is_running(&self) -> bool {
        *self.is_running.read()
    }

    fn find_input_device(&self, host: &Host) -> Result<Device, String> {
        let selected = self.selected_input.read().clone();

        if let Some(name) = selected {
            self.find_device_by_name(host, &name, true)
        } else {
            host.default_input_device()
                .ok_or_else(|| "No default input device found".to_string())
        }
    }

    fn find_output_device(&self, host: &Host) -> Result<Device, String> {
        let selected = self.selected_output.read().clone();

        if let Some(name) = selected {
            self.find_device_by_name(host, &name, false)
        } else {
            self.find_cable_device(host).or_else(|_| {
                host.default_output_device()
                    .ok_or_else(|| "No default output device found".to_string())
            })
        }
    }

    fn find_cable_device(&self, host: &Host) -> Result<Device, String> {
        let devices = host.output_devices().map_err(|e| e.to_string())?;

        for device in devices {
            if let Ok(device_name) = device.name() {
                let name_lower = device_name.to_lowercase();
                if name_lower.contains("cable")
                    && name_lower.contains("input")
                    && !name_lower.contains("16ch")
                {
                    println!("Found VB-Audio device: {}", device_name);
                    return Ok(device);
                }
            }
        }

        Err("VB-Audio CABLE Input not found".to_string())
    }

    fn find_device_by_name(
        &self,
        host: &Host,
        name: &str,
        is_input: bool,
    ) -> Result<Device, String> {
        let devices = if is_input {
            host.input_devices()
        } else {
            host.output_devices()
        }
        .map_err(|e| format!("Failed to get devices: {}", e))?;

        let mut available_devices = Vec::new();
        let mut best_match: Option<Device> = None;
        let name_lower = name.to_lowercase();
        
        for device in devices {
            if let Ok(device_name) = device.name() {
                available_devices.push(device_name.clone());
                
                // Try exact match first
                if device_name == name {
                    return Ok(device);
                }
                
                // Try case-insensitive match
                if device_name.to_lowercase() == name_lower {
                    best_match = Some(device);
                    continue;
                }
                
                // Try partial match: strip "Par défaut - " or "Default - " prefix
                let normalized_name = name_lower
                    .strip_prefix("par défaut - ")
                    .or_else(|| name_lower.strip_prefix("default - "))
                    .unwrap_or(&name_lower);
                
                if device_name.to_lowercase().contains(normalized_name) {
                    best_match = Some(device);
                }
            }
        }
        
        // Return best match if found
        if let Some(device) = best_match {
            return Ok(device);
        }
        
        // Build a helpful error message with available devices
        let device_type = if is_input { "input" } else { "output" };
        let available_list = available_devices.join(", ");
        Err(format!(
            "Device '{}' not found. Available {} devices: [{}]",
            name, device_type, available_list
        ))
    }

    pub fn get_available_devices(
        &self,
    ) -> Result<(Vec<(String, String)>, Vec<(String, String)>), String> {
        let host = cpal::default_host();

        let input_devices = host
            .input_devices()
            .map_err(|e| format!("Failed to get input devices: {}", e))?;

        let output_devices = host
            .output_devices()
            .map_err(|e| format!("Failed to get output devices: {}", e))?;

        let inputs: Vec<(String, String)> = input_devices
            .enumerate()
            .filter_map(|(i, device)| {
                device
                    .name()
                    .ok()
                    .map(|name| (format!("input_{}", i), name))
            })
            .collect();

        let outputs: Vec<(String, String)> = output_devices
            .enumerate()
            .filter_map(|(i, device)| {
                device
                    .name()
                    .ok()
                    .map(|name| (format!("output_{}", i), name))
            })
            .collect();

        Ok((inputs, outputs))
    }
}

// Helper: dB to linear amplitude conversion.
// Used in the passthrough output_gain stage (mixer_enabled = false path).
fn db_to_linear(db: f32) -> f32 {
    10_f32.powf(db / 20.0)
}
