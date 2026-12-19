use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, Stream};
use hound::{SampleFormat as HoundSampleFormat, WavSpec, WavWriter};
use once_cell::sync::Lazy;
use rubato::{SincFixedIn, SincInterpolationParameters, SincInterpolationType, WindowFunction, Resampler};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{Window, Emitter, Manager};
use std::process::Command as ProcessCommand;

struct SendStream(Stream);

unsafe impl Send for SendStream {}

static STT_STREAMS: Lazy<Arc<Mutex<Vec<SendStream>>>> =
    Lazy::new(|| Arc::new(Mutex::new(Vec::new())));
static STT_RUNNING: Lazy<Arc<AtomicBool>> = Lazy::new(|| Arc::new(AtomicBool::new(false)));
static RECENT_AGENT_TEXT: Lazy<Arc<Mutex<Vec<(String, Instant)>>>> =
    Lazy::new(|| Arc::new(Mutex::new(Vec::new())));

#[derive(Debug, Deserialize, Clone)]
pub struct LocalSttConfig {
    whisper_path: String,
    model_path: String,
    language: Option<String>,
    translate: Option<bool>,
    chunk_seconds: Option<f32>,
    initial_prompt: Option<String>,
    overlap_seconds: Option<f32>,
}

#[derive(Debug, Serialize, Clone)]
struct LocalSttEvent {
    text: String,
    chunk_index: usize,
    is_final: bool,
    speaker: String,
}

#[derive(Debug, Serialize, Clone)]
struct LocalSttStatus {
    status: String,
    message: String,
}

fn rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|s| s * s).sum();
    (sum_sq / samples.len() as f32).sqrt()
}

fn downmix_f32(data: &[f32], channels: usize) -> Vec<f32> {
    data.chunks(channels)
        .map(|frame| frame.iter().sum::<f32>() / channels as f32)
        .collect()
}

fn sinc_resample(input: &[f32], source_rate: u32, target_rate: u32) -> Result<Vec<f32>, String> {
    if input.is_empty() || source_rate == target_rate {
        return Ok(input.to_vec());
    }

    let params = SincInterpolationParameters {
        sinc_len: 256,
        f_cutoff: 0.95,
        interpolation: SincInterpolationType::Linear,
        oversampling_factor: 256,
        window: WindowFunction::BlackmanHarris2,
    };

    let mut resampler = SincFixedIn::<f32>::new(
        target_rate as f64 / source_rate as f64,
        2.0,
        params,
        input.len(),
        1,
    )
    .map_err(|e| format!("Failed to create sinc resampler: {e}"))?;

    let waves_in = vec![input.to_vec()];
    let waves_out = resampler
        .process(&waves_in, None)
        .map_err(|e| format!("Sinc resample failed: {e}"))?;

    Ok(waves_out.into_iter().next().unwrap_or_default())
}

fn write_wav(path: &Path, samples: &[f32], sample_rate: u32) -> Result<(), String> {
    let spec = WavSpec {
        channels: 1,
        sample_rate,
        bits_per_sample: 16,
        sample_format: HoundSampleFormat::Int,
    };
    let mut writer = WavWriter::create(path, spec)
        .map_err(|e| format!("Failed to create STT chunk WAV: {e}"))?;

    for sample in samples {
        let clipped = sample.clamp(-1.0, 1.0);
        writer
            .write_sample((clipped * i16::MAX as f32) as i16)
            .map_err(|e| format!("Failed to write STT sample: {e}"))?;
    }

    writer
        .finalize()
        .map_err(|e| format!("Failed to finalize STT chunk WAV: {e}"))
}

fn clean_whisper_stdout(stdout: &str) -> String {
    let text = stdout
        .lines()
        .map(str::trim)
        .filter(|line| {
            !line.is_empty()
                && !line.starts_with("whisper_")
                && !line.starts_with("main:")
                && !line.starts_with("system_info:")
        })
        .collect::<Vec<_>>()
        .join(" ");

    text.replace("[BLANK_AUDIO]", "")
        .replace("[ Silence ]", "")
        .trim()
        .to_string()
}

fn normalize_transcript(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace())
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn remember_agent_text(text: &str) {
    let normalized = normalize_transcript(text);
    if normalized.is_empty() {
        return;
    }

    let mut recent = RECENT_AGENT_TEXT.lock().unwrap();
    let now = Instant::now();
    recent.retain(|(_, seen_at)| now.duration_since(*seen_at) < Duration::from_secs(12));
    recent.push((normalized, now));
}

fn looks_like_recent_agent_text(text: &str) -> bool {
    let normalized = normalize_transcript(text);
    if normalized.is_empty() {
        return false;
    }

    let mut recent = RECENT_AGENT_TEXT.lock().unwrap();
    let now = Instant::now();
    recent.retain(|(_, seen_at)| now.duration_since(*seen_at) < Duration::from_secs(12));
    recent.iter().any(|(agent_text, _)| agent_text == &normalized)
}

fn run_whisper(config: &LocalSttConfig, wav_path: &Path) -> Result<String, String> {
    let mut command = ProcessCommand::new(&config.whisper_path);

    command
        .args(["-m", &config.model_path])
        .args(["-f", &wav_path.to_string_lossy()])
        .args(["-nt", "-np"]);

    if let Some(language) = config.language.as_deref() {
        let language = language.trim();
        if !language.is_empty() && language != "auto" {
            command.args(["-l", language]);
        }
    }

    if config.translate.unwrap_or(false) {
        command.args(["-tr"]);
    }

    if let Some(prompt) = config.initial_prompt.as_deref() {
        let prompt = prompt.trim();
        if !prompt.is_empty() {
            command.args(["--prompt", prompt]);
        }
    }

    let output = command
        .output()
        .map_err(|e| format!("Failed to run local Whisper: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            format!("Whisper exited with status {}", output.status.code().unwrap_or(-1))
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(clean_whisper_stdout(&stdout))
}

fn default_input_device(host: &cpal::Host) -> Result<(cpal::Device, String), String> {
    let device = host
        .default_input_device()
        .ok_or_else(|| "No input microphone found for local STT.".to_string())?;
    let name = device
        .name()
        .unwrap_or_else(|_| "Default microphone".to_string());
    Ok((device, name))
}

fn default_output_device(host: &cpal::Host) -> Result<(cpal::Device, String), String> {
    let device = host
        .default_output_device()
        .ok_or_else(|| "No output device found for client loopback STT.".to_string())?;
    let name = device
        .name()
        .unwrap_or_else(|_| "Default output".to_string());
    Ok((device, name))
}

fn emit_status(window: &Window, status: &str, message: impl Into<String>) {
    let _ = window.emit(
        "local-stt-status",
        LocalSttStatus {
            status: status.to_string(),
            message: message.into(),
        },
    );
}

fn process_chunks(
    window: Window,
    config: LocalSttConfig,
    samples: Arc<Mutex<Vec<f32>>>,
    source_rate: u32,
    speaker: String,
) {
    let target_rate = 16_000;
    let chunk_seconds = config.chunk_seconds.unwrap_or(3.0).clamp(1.0, 10.0);
    let chunk_samples = (source_rate as f32 * chunk_seconds) as usize;
    let overlap_seconds = config.overlap_seconds.unwrap_or(1.0).clamp(0.0, chunk_seconds * 0.5);
    let overlap_samples = (source_rate as f32 * overlap_seconds) as usize;
    let mut chunk_index = 0usize;
    let mut overlap_buf: Vec<f32> = Vec::new();

    emit_status(&window, "running", format!("Local STT is listening on {speaker}"));

    while STT_RUNNING.load(Ordering::SeqCst) {
        thread::sleep(Duration::from_millis(350));

        let ready = {
            let guard = samples.lock().unwrap();
            overlap_buf.len() + guard.len() >= chunk_samples
        };
        if !ready {
            continue;
        }

        let chunk = {
            let mut guard = samples.lock().unwrap();
            let needed = chunk_samples - overlap_buf.len();
            let take = needed.min(guard.len());
            let mut full = std::mem::take(&mut overlap_buf);
            full.extend(guard.drain(..take));
            overlap_buf = full[full.len().saturating_sub(overlap_samples)..].to_vec();
            full
        };

        if rms(&chunk) < 0.0015 {
            continue;
        }

        emit_status(&window, "running", format!("Captured {speaker} audio, transcribing..."));

        let resampled = match sinc_resample(&chunk, source_rate, target_rate) {
            Ok(r) => r,
            Err(err) => {
                emit_status(&window, "error", err);
                continue;
            }
        };
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let wav_path = std::env::temp_dir().join(format!("voice-mixer-stt-{}-{now_ms}.wav", speaker));

        if let Err(err) = write_wav(&wav_path, &resampled, target_rate) {
            emit_status(&window, "error", err);
            continue;
        }

        match run_whisper(&config, &wav_path) {
            Ok(text) if !text.is_empty() => {
                if speaker == "agent" {
                    remember_agent_text(&text);
                } else if looks_like_recent_agent_text(&text) {
                    emit_status(
                        &window,
                        "running",
                        "Ignored client transcript because it matched recent agent mic audio",
                    );
                    let _ = std::fs::remove_file(wav_path);
                    continue;
                }

                emit_status(&window, "running", format!("Transcript ready from {speaker}"));
                let _ = window.emit(
                    "local-stt-transcript",
                    LocalSttEvent {
                        text,
                        chunk_index,
                        is_final: false,
                        speaker: speaker.clone(),
                    },
                );
                chunk_index += 1;
            }
            Ok(_) => {}
            Err(err) => {
                emit_status(&window, "error", err);
            }
        }

        let _ = std::fs::remove_file(wav_path);
    }

    emit_status(&window, "stopped", format!("Local STT stopped ({})", speaker));
}

fn build_stt_stream(
    device: &cpal::Device,
    config: &cpal::SupportedStreamConfig,
    samples: Arc<Mutex<Vec<f32>>>,
) -> Result<cpal::Stream, String> {
    let channels = config.channels() as usize;
    let samples_for_stream = Arc::clone(&samples);
    let err_fn = |err| eprintln!("[local-stt] stream error: {err}");

    match config.sample_format() {
        SampleFormat::F32 => device
            .build_input_stream(
                &config.clone().into(),
                move |data: &[f32], _: &cpal::InputCallbackInfo| {
                    if STT_RUNNING.load(Ordering::SeqCst) {
                        samples_for_stream.lock().unwrap().extend(downmix_f32(data, channels));
                    }
                },
                err_fn,
                None,
            )
            .map_err(|e| format!("Failed to build F32 STT stream: {e}")),
        SampleFormat::I16 => device
            .build_input_stream(
                &config.clone().into(),
                move |data: &[i16], _: &cpal::InputCallbackInfo| {
                    if STT_RUNNING.load(Ordering::SeqCst) {
                        let floats = data
                            .iter()
                            .map(|&sample| sample as f32 / i16::MAX as f32)
                            .collect::<Vec<f32>>();
                        samples_for_stream
                            .lock()
                            .unwrap()
                            .extend(downmix_f32(&floats, channels));
                    }
                },
                err_fn,
                None,
            )
            .map_err(|e| format!("Failed to build I16 STT stream: {e}")),
        SampleFormat::U16 => device
            .build_input_stream(
                &config.clone().into(),
                move |data: &[u16], _: &cpal::InputCallbackInfo| {
                    if STT_RUNNING.load(Ordering::SeqCst) {
                        let floats = data
                            .iter()
                            .map(|&sample| (sample as f32 / u16::MAX as f32) * 2.0 - 1.0)
                            .collect::<Vec<f32>>();
                        samples_for_stream
                            .lock()
                            .unwrap()
                            .extend(downmix_f32(&floats, channels));
                    }
                },
                err_fn,
                None,
            )
            .map_err(|e| format!("Failed to build U16 STT stream: {e}")),
        other => Err(format!("Unsupported sample format: {other:?}")),
    }
}

fn start_capture_stream(
    window: &Window,
    device: cpal::Device,
    device_name: String,
    speaker: &str,
    config: &LocalSttConfig,
) -> Result<(), String> {
    let stream_config = device
        .default_input_config()
        .map_err(|e| format!("Failed to get {speaker} STT input config for {device_name}: {e}"))?;
    let samples = Arc::new(Mutex::new(Vec::<f32>::new()));
    let source_rate = stream_config.sample_rate().0;
    let stream = build_stt_stream(&device, &stream_config, Arc::clone(&samples))?;

    stream
        .play()
        .map_err(|e| format!("Failed to start {speaker} STT stream for {device_name}: {e}"))?;

    STT_STREAMS.lock().unwrap().push(SendStream(stream));
    emit_status(
        window,
        "running",
        format!("Local STT {speaker} stream started on {device_name}"),
    );

    let w = window.clone();
    let c = config.clone();
    let speaker_name = speaker.to_string();
    thread::spawn(move || {
        process_chunks(w, c, samples, source_rate, speaker_name);
    });

    Ok(())
}

fn start_loopback_stream(
    window: &Window,
    device: cpal::Device,
    device_name: String,
    speaker: &str,
    config: &LocalSttConfig,
) -> Result<(), String> {
    let stream_config = device
        .default_output_config()
        .map_err(|e| format!("Failed to get {speaker} loopback output config for {device_name}: {e}"))?;
    let samples = Arc::new(Mutex::new(Vec::<f32>::new()));
    let source_rate = stream_config.sample_rate().0;
    let stream = build_stt_stream(&device, &stream_config, Arc::clone(&samples))?;

    stream
        .play()
        .map_err(|e| format!("Failed to start {speaker} loopback stream for {device_name}: {e}"))?;

    STT_STREAMS.lock().unwrap().push(SendStream(stream));
    emit_status(
        window,
        "running",
        format!("Local STT {speaker} loopback started on {device_name}"),
    );

    let w = window.clone();
    let c = config.clone();
    let speaker_name = speaker.to_string();
    thread::spawn(move || {
        process_chunks(w, c, samples, source_rate, speaker_name);
    });

    Ok(())
}

#[tauri::command]
pub fn start_local_stt(
    app: tauri::AppHandle,
    window: Window,
    mut config: LocalSttConfig,
) -> Result<String, String> {
    if STT_RUNNING.swap(true, Ordering::SeqCst) {
        return Err("Local STT is already running".to_string());
    }

    // --- Bundled Path Resolution ---
    // Resolve the resource directory once — Tauri places bundled resources and
    // sidecar binaries here at install time. During `tauri dev` it points to the
    // source `src-tauri` folder, so the paths work in both dev and production.
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|e| {
            STT_RUNNING.store(false, Ordering::SeqCst);
            format!("Cannot resolve resource directory: {e}")
        })?;

    // Resolve whisper-cli binary path
    if config.whisper_path.is_empty() || config.whisper_path == "bundled" {
        // Tauri v2 sidecar naming: binaries/<name>-<target-triple>[.exe]
        let sidecar_name = if cfg!(target_os = "windows") {
            "whisper-cli.exe"
        } else {
            "whisper-cli"
        };

        // Try the exact sidecar path with target triple first.
        // Tauri v2 sidecars are named <name>-<target-triple>[.exe].
        // The target triple is baked in at compile time via build.rs / env.
        let target_triple = env!("TARGET_TRIPLE");
        let sidecar_with_triple = if cfg!(target_os = "windows") {
            format!("binaries/whisper-cli-{target_triple}.exe")
        } else {
            format!("binaries/whisper-cli-{target_triple}")
        };

        let candidates = [
            resource_dir.join(&sidecar_with_triple),
            resource_dir.join(format!("binaries/{sidecar_name}")),
            resource_dir.join(sidecar_name),
        ];

        let mut resolved = false;
        for candidate in &candidates {
            if candidate.is_file() {
                config.whisper_path = candidate.to_string_lossy().to_string();
                resolved = true;
                break;
            }
        }

        if !resolved {
            STT_RUNNING.store(false, Ordering::SeqCst);
            return Err(format!(
                "Bundled whisper-cli not found. Searched:\n{}",
                candidates.iter().map(|p| format!("  - {}", p.display())).collect::<Vec<_>>().join("\n")
            ));
        }
    }

    // Resolve model file path
    if config.model_path.is_empty() || config.model_path == "bundled" {
        let candidates = [
            resource_dir.join("resources/ggml-base.bin"),
            resource_dir.join("ggml-base.bin"),
        ];

        let mut resolved = false;
        for candidate in &candidates {
            if candidate.is_file() {
                config.model_path = candidate.to_string_lossy().to_string();
                resolved = true;
                break;
            }
        }

        if !resolved {
            STT_RUNNING.store(false, Ordering::SeqCst);
            return Err(format!(
                "Bundled Whisper model not found. Searched:\n{}",
                candidates.iter().map(|p| format!("  - {}", p.display())).collect::<Vec<_>>().join("\n")
            ));
        }
    }
    // -------------------------------

    // Validate user-provided paths
    if !Path::new(&config.whisper_path).is_file() {
        STT_RUNNING.store(false, Ordering::SeqCst);
        return Err(format!(
            "Whisper executable not found: {}",
            config.whisper_path
        ));
    }

    if !Path::new(&config.model_path).is_file() {
        STT_RUNNING.store(false, Ordering::SeqCst);
        return Err(format!(
            "Whisper model not found: {}",
            config.model_path
        ));
    }

    let host = cpal::default_host();
    let (agent_device, _agent_device_name) = match default_input_device(&host) {
        Ok(device) => device,
        Err(err) => {
            STT_RUNNING.store(false, Ordering::SeqCst);
            return Err(err);
        }
    };

    if let Err(err) = start_capture_stream(
        &window,
        agent_device,
        _agent_device_name,
        "agent",
        &config,
    ) {
        STT_RUNNING.store(false, Ordering::SeqCst);
        *STT_STREAMS.lock().unwrap() = Vec::new();
        return Err(err);
    }

    match default_output_device(&host) {
        Ok((client_output_device, client_output_name)) => {
            if let Err(err) = start_loopback_stream(
                &window,
                client_output_device,
                client_output_name,
                "client",
                &config,
            ) {
                emit_status(&window, "warning", format!("Client default output loopback failed: {err}"));
            }
        }
        Err(err) => {
            emit_status(&window, "warning", format!("Client STT could not open default output: {err}"));
        }
    }

    Ok("ok".to_string())
}

#[tauri::command]
pub fn stop_local_stt() -> Result<String, String> {
    STT_RUNNING.store(false, Ordering::SeqCst);
    *STT_STREAMS.lock().unwrap() = Vec::new();
    Ok("ok".to_string())
}
