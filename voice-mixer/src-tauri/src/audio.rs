use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, Stream};
use hound::{SampleFormat as HoundSampleFormat, WavSpec, WavWriter};
use once_cell::sync::Lazy;
use std::sync::{Arc, Mutex};

// ---------------------------------------------------------------------------
// cpal::Stream is not `Send` on Windows (WASAPI). We still need to keep the
// stream alive in a `static`/`Mutex` between start_recording and stop_recording.
// Holding it behind this wrapper + Mutex matches common cpal + Tauri patterns.
// ---------------------------------------------------------------------------

struct SendStream(Stream);

unsafe impl Send for SendStream {}

// ---------------------------------------------------------------------------
// Global state
// ---------------------------------------------------------------------------

static AUDIO_LEVEL: Lazy<Arc<Mutex<f32>>> = Lazy::new(|| Arc::new(Mutex::new(0.0)));

static ACTIVE_STREAM: Lazy<Arc<Mutex<Option<SendStream>>>> =
    Lazy::new(|| Arc::new(Mutex::new(None)));

static RECORDING_SAMPLES: Lazy<Arc<Mutex<Vec<f32>>>> =
    Lazy::new(|| Arc::new(Mutex::new(Vec::new())));

static IS_RECORDING: Lazy<Arc<Mutex<bool>>> = Lazy::new(|| Arc::new(Mutex::new(false)));

// Capture the sample rate when a stream is started so stop_recording can use it.
static SAMPLE_RATE: Lazy<Arc<Mutex<u32>>> = Lazy::new(|| Arc::new(Mutex::new(44100)));

// ---------------------------------------------------------------------------
// Helper: calculate RMS of a f32 slice
// ---------------------------------------------------------------------------

fn rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|s| s * s).sum();
    (sum_sq / samples.len() as f32).sqrt()
}

// ---------------------------------------------------------------------------
// Tauri commands
// ---------------------------------------------------------------------------

/// Return the names of all available input devices on the default host.
#[tauri::command]
pub fn list_audio_devices() -> Vec<String> {
    let host = cpal::default_host();
    host.input_devices()
        .map(|devs| devs.filter_map(|d| d.name().ok()).collect())
        .unwrap_or_default()
}

/// Return the current RMS audio level (0.0 – 1.0).
#[tauri::command]
pub fn get_audio_level() -> f32 {
    *AUDIO_LEVEL.lock().unwrap()
}

/// Start capturing audio from the default input device.
///
/// This also begins accumulating samples so that `stop_recording` can write a WAV.
/// Returns `"ok"` on success or an error string.
#[tauri::command]
pub fn start_recording() -> Result<String, String> {
    // Prevent double-start
    {
        let mut is_rec = IS_RECORDING.lock().unwrap();
        if *is_rec {
            return Err("Recording is already in progress".to_string());
        }
        *is_rec = true;
    }

    // Clear any leftover samples from a previous session
    RECORDING_SAMPLES.lock().unwrap().clear();

    let host = cpal::default_host();
    let device = host
        .default_input_device()
        .ok_or_else(|| "No default input device found".to_string())?;

    let config = device
        .default_input_config()
        .map_err(|e| format!("Could not get default input config: {e}"))?;

    // Store sample rate for later use in stop_recording
    *SAMPLE_RATE.lock().unwrap() = config.sample_rate().0;

    let channels = config.channels() as usize;

    // Clones of the shared state for the closure
    let level_arc = Arc::clone(&AUDIO_LEVEL);
    let samples_arc = Arc::clone(&RECORDING_SAMPLES);
    let is_rec_arc = Arc::clone(&IS_RECORDING);

    let err_fn = |err| eprintln!("[audio] stream error: {err}");

    let stream = match config.sample_format() {
        SampleFormat::F32 => {
            device
                .build_input_stream(
                    &config.into(),
                    move |data: &[f32], _: &cpal::InputCallbackInfo| {
                        // Update the live level meter
                        let level = rms(data).min(1.0);
                        *level_arc.lock().unwrap() = level;

                        // Accumulate samples if still recording
                        if *is_rec_arc.lock().unwrap() {
                            let mut buf = samples_arc.lock().unwrap();
                            // Downmix to mono by averaging channels
                            let mono_iter = data.chunks(channels).map(|frame| {
                                frame.iter().sum::<f32>() / channels as f32
                            });
                            buf.extend(mono_iter);
                        }
                    },
                    err_fn,
                    None,
                )
                .map_err(|e| format!("Failed to build F32 input stream: {e}"))?
        }
        SampleFormat::I16 => {
            device
                .build_input_stream(
                    &config.into(),
                    move |data: &[i16], _: &cpal::InputCallbackInfo| {
                        // Convert i16 → f32 for uniform processing
                        let floats: Vec<f32> =
                            data.iter().map(|&s| s as f32 / i16::MAX as f32).collect();

                        let level = rms(&floats).min(1.0);
                        *level_arc.lock().unwrap() = level;

                        if *is_rec_arc.lock().unwrap() {
                            let mut buf = samples_arc.lock().unwrap();
                            let mono_iter = floats.chunks(channels).map(|frame| {
                                frame.iter().sum::<f32>() / channels as f32
                            });
                            buf.extend(mono_iter);
                        }
                    },
                    err_fn,
                    None,
                )
                .map_err(|e| format!("Failed to build I16 input stream: {e}"))?
        }
        SampleFormat::U16 => {
            device
                .build_input_stream(
                    &config.into(),
                    move |data: &[u16], _: &cpal::InputCallbackInfo| {
                        let floats: Vec<f32> = data
                            .iter()
                            .map(|&s| (s as f32 / u16::MAX as f32) * 2.0 - 1.0)
                            .collect();

                        let level = rms(&floats).min(1.0);
                        *level_arc.lock().unwrap() = level;

                        if *is_rec_arc.lock().unwrap() {
                            let mut buf = samples_arc.lock().unwrap();
                            let mono_iter = floats.chunks(channels).map(|frame| {
                                frame.iter().sum::<f32>() / channels as f32
                            });
                            buf.extend(mono_iter);
                        }
                    },
                    err_fn,
                    None,
                )
                .map_err(|e| format!("Failed to build U16 input stream: {e}"))?
        }
        other => {
            *IS_RECORDING.lock().unwrap() = false;
            return Err(format!("Unsupported sample format: {other:?}"));
        }
    };

    stream
        .play()
        .map_err(|e| format!("Failed to start audio stream: {e}"))?;

    // Store the stream so it stays alive
    *ACTIVE_STREAM.lock().unwrap() = Some(SendStream(stream));

    Ok("ok".to_string())
}

/// Stop the active recording, write the collected samples to `output_path` as a
/// 32-bit float mono WAV, and return the path.
#[tauri::command]
pub fn stop_recording(output_path: String) -> Result<String, String> {
    // Signal the callback to stop collecting
    *IS_RECORDING.lock().unwrap() = false;

    // Drop the stream — this stops the audio capture thread
    *ACTIVE_STREAM.lock().unwrap() = None;

    // Reset the live level
    *AUDIO_LEVEL.lock().unwrap() = 0.0;

    // Take ownership of the recorded samples
    let samples: Vec<f32> = {
        let mut buf = RECORDING_SAMPLES.lock().unwrap();
        std::mem::take(&mut *buf)
    };

    if samples.is_empty() {
        return Err("No audio samples were recorded".to_string());
    }

    let sample_rate = *SAMPLE_RATE.lock().unwrap();

    // Write a 32-bit float mono WAV
    let spec = WavSpec {
        channels: 1,
        sample_rate,
        bits_per_sample: 32,
        sample_format: HoundSampleFormat::Float,
    };

    let mut writer = WavWriter::create(&output_path, spec)
        .map_err(|e| format!("Failed to create WAV file at '{output_path}': {e}"))?;

    for sample in &samples {
        writer
            .write_sample(*sample)
            .map_err(|e| format!("Failed to write sample: {e}"))?;
    }

    writer
        .finalize()
        .map_err(|e| format!("Failed to finalize WAV file: {e}"))?;

    Ok(output_path)
}
