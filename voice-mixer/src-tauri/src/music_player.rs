use parking_lot::RwLock;
use std::path::PathBuf;
use std::sync::Arc;

use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::{MediaSourceStream, MediaSourceStreamOptions};
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use symphonia::default::{get_codecs, get_probe};

#[derive(Clone)]
pub struct MusicPlayer {
    inner: Arc<RwLock<MusicInner>>,
}

struct MusicInner {
    is_playing: bool,
    volume: f32,
    looping: bool,
    samples: Vec<f32>,
    channels: u16,
    sample_rate: u32,
    cursor_in_frames: f64,
}

impl MusicPlayer {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(RwLock::new(MusicInner {
                is_playing: false,
                volume: 0.5,
                looping: false,
                samples: Vec::new(),
                channels: 0,
                sample_rate: 0,
                cursor_in_frames: 0.0,
            })),
        }
    }

    pub fn load(&self, file_path: &str) -> Result<(), String> {
        let path = PathBuf::from(file_path);
        if !path.exists() {
            return Err(format!("File not found: {}", file_path));
        }

        let (samples, channels, sample_rate) = decode_to_f32_interleaved(&path)?;

        let mut g = self.inner.write();
        g.samples = samples;
        g.channels = channels;
        g.sample_rate = sample_rate;
        g.cursor_in_frames = 0.0;
        g.is_playing = false;

        println!(
            "✅ Music loaded ({} Hz, {} ch, {} samples)",
            sample_rate,
            channels,
            g.samples.len()
        );
        Ok(())
    }

    pub fn play(&self) -> Result<(), String> {
        let mut g = self.inner.write();
        if g.samples.is_empty() || g.sample_rate == 0 || g.channels == 0 {
            return Err("No music file loaded".to_string());
        }
        g.is_playing = true;
        println!("▶️ Music playing");
        Ok(())
    }

    pub fn pause(&self) {
        let mut g = self.inner.write();
        g.is_playing = false;
        println!("⏸️ Music paused");
    }

    pub fn stop(&self) {
        let mut g = self.inner.write();
        g.is_playing = false;
        g.cursor_in_frames = 0.0;
        println!("⏹️ Music stopped");
    }

    pub fn set_volume(&self, volume: f32) {
        let mut g = self.inner.write();
        g.volume = volume.clamp(0.0, 1.0);
        println!("🔊 Music volume: {:.0}%", g.volume * 100.0);
    }

    pub fn set_loop(&self, looping: bool) {
        let mut g = self.inner.write();
        g.looping = looping;
        println!("🔁 Music loop: {}", if looping { "ON" } else { "OFF" });
    }

    pub fn is_playing(&self) -> bool {
        self.inner.read().is_playing
    }

    pub fn get_position(&self) -> f32 {
        let g = self.inner.read();
        if g.sample_rate == 0 {
            return 0.0;
        }
        (g.cursor_in_frames as f32) / (g.sample_rate as f32)
    }

    pub fn pull_audio(
        &self,
        out_len: usize,
        out_channels: usize,
        out_sample_rate: u32,
    ) -> Vec<f32> {
        let mut g = self.inner.write();

        if !g.is_playing || g.samples.is_empty() || g.sample_rate == 0 || g.channels == 0 {
            return vec![0.0; out_len];
        }

        let in_channels = g.channels as usize;
        let in_sr = g.sample_rate as f64;
        let out_sr = out_sample_rate as f64;
        let out_frames = if out_channels > 0 {
            out_len / out_channels
        } else {
            out_len
        };
        let in_total_frames = g.samples.len() / in_channels;

        if in_total_frames == 0 {
            return vec![0.0; out_len];
        }

        // Step size in input-file frames per output frame
        let step_in_frames = in_sr / out_sr;

        let mut out = vec![0.0f32; out_len];

        for of in 0..out_frames {
            // Wrap / stop at end of file
            if g.cursor_in_frames as usize >= in_total_frames {
                if g.looping {
                    g.cursor_in_frames = 0.0;
                } else {
                    g.is_playing = false;
                    break;
                }
            }

            let pos = g.cursor_in_frames;
            let f0 = pos.floor() as usize;
            let frac = (pos - pos.floor()) as f32;
            // f1 must not exceed the last valid frame
            let f1 = (f0 + 1).min(in_total_frames - 1);

            for oc in 0..out_channels {
                // Map output channel → input channel with proper channel-count handling
                let sample = if in_channels == 1 {
                    // Mono source → any number of output channels
                    lerp(g.samples[f0], g.samples[f1], frac)
                } else if in_channels >= 2 && out_channels == 1 {
                    // Stereo (or more) → mono: average L+R
                    let l0 = g.samples[f0 * in_channels];
                    let r0 = g.samples[f0 * in_channels + 1];
                    let l1 = g.samples[f1 * in_channels];
                    let r1 = g.samples[f1 * in_channels + 1];
                    lerp((l0 + r0) * 0.5, (l1 + r1) * 0.5, frac)
                } else {
                    // General case: clamp channel index to available channels
                    let ic = oc.min(in_channels - 1);
                    lerp(
                        g.samples[f0 * in_channels + ic],
                        g.samples[f1 * in_channels + ic],
                        frac,
                    )
                };

                out[of * out_channels + oc] = sample * g.volume;
            }

            g.cursor_in_frames += step_in_frames;
        }

        out
    }
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn decode_to_f32_interleaved(path: &PathBuf) -> Result<(Vec<f32>, u16, u32), String> {
    let file = std::fs::File::open(path).map_err(|e| format!("Open failed: {e}"))?;
    let mss = MediaSourceStream::new(Box::new(file), MediaSourceStreamOptions::default());
    let mut hint = Hint::new();
    if let Some(extension) = path.extension().and_then(|ext| ext.to_str()) {
        hint.with_extension(extension);
    }

    let probed = get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| format!("Probe format failed: {e}"))?;

    let mut format = probed.format;

    let track = format
        .default_track()
        .ok_or_else(|| "No default track".to_string())?;

    let codec_params = &track.codec_params;

    let sample_rate = codec_params
        .sample_rate
        .ok_or_else(|| "No sample rate".to_string())?;

    let channels = codec_params
        .channels
        .ok_or_else(|| "No channels".to_string())?
        .count() as u16;

    let mut decoder = get_codecs()
        .make(codec_params, &DecoderOptions::default())
        .map_err(|e| format!("Decoder init failed: {e}"))?;

    let mut out: Vec<f32> = Vec::new();

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(_)) => break,
            Err(e) => return Err(format!("Read packet failed: {e}")),
        };

        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(e) => return Err(format!("Decode failed: {e}")),
        };

        let spec = *decoded.spec();
        let mut sb = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
        sb.copy_interleaved_ref(decoded);

        out.extend_from_slice(sb.samples());
    }

    Ok((out, channels, sample_rate))
}
