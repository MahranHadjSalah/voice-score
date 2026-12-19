use parking_lot::RwLock;
use std::fs::File;
use std::io::Write;
use std::path::Path;
use std::sync::Arc;

/// Voice recorder captures processed audio output for testing/preview.
/// Records up to 60 seconds (48kHz mono = 2.88M samples max).
#[derive(Clone)]
pub struct VoiceRecorder {
    inner: Arc<RwLock<RecorderInner>>,
}

struct RecorderInner {
    is_recording: bool,
    is_playing: bool,
    buffer: Vec<f32>,
    max_samples: usize,
    sample_rate: u32,
    // Playback cursor
    play_cursor: usize,
}

impl VoiceRecorder {
    pub fn new(sample_rate: u32, max_duration_secs: usize) -> Self {
        let max_samples = sample_rate as usize * max_duration_secs;
        Self {
            inner: Arc::new(RwLock::new(RecorderInner {
                is_recording: false,
                is_playing: false,
                buffer: Vec::with_capacity(max_samples),
                max_samples,
                sample_rate,
                play_cursor: 0,
            })),
        }
    }

    /// Start recording — clears any previous recording
    pub fn start_recording(&self) {
        let mut g = self.inner.write();
        g.buffer.clear();
        g.is_recording = true;
        g.is_playing = false;
        g.play_cursor = 0;
        println!("🔴 Voice recording started");
    }

    /// Stop recording
    pub fn stop_recording(&self) {
        let mut g = self.inner.write();
        g.is_recording = false;
        println!(
            "⏹️  Voice recording stopped — {} samples captured",
            g.buffer.len()
        );
    }

    /// Push samples into the recording buffer (called from audio thread)
    pub fn push_samples(&self, samples: &[f32]) {
        let mut g = self.inner.write();
        if !g.is_recording {
            return;
        }

        // Check if we're getting any signal
        let max_sample = samples.iter().map(|s| s.abs()).fold(0.0f32, f32::max);

        // Append samples up to max capacity
        let remaining = g.max_samples.saturating_sub(g.buffer.len());
        let to_push = samples.len().min(remaining);

        if to_push > 0 {
            g.buffer.extend_from_slice(&samples[..to_push]);

            // Log every 1 second to show we're recording
            if g.buffer.len() % (g.sample_rate as usize) < samples.len() {
                let elapsed = g.buffer.len() as f32 / g.sample_rate as f32;
                println!("🔴 Recording: {:.1}s (peak: {:.3})", elapsed, max_sample);
            }
        }

        // Stop automatically if buffer is full
        if g.buffer.len() >= g.max_samples {
            g.is_recording = false;
            println!("⏹️  Voice recording stopped automatically (buffer full)");
        }
    }

    /// Start playback of recorded audio
    pub fn start_playback(&self) -> Result<(), String> {
        let mut g = self.inner.write();
        if g.buffer.is_empty() {
            return Err("No recording available to play".to_string());
        }
        if g.buffer.len() < 100 {
            return Err(format!("Recording too short ({} samples)", g.buffer.len()));
        }
        g.is_playing = true;
        g.play_cursor = 0;
        let duration = g.buffer.len() as f32 / g.sample_rate as f32;
        println!(
            "▶️  Playback started — {:.2}s ({} samples at {}Hz)",
            duration,
            g.buffer.len(),
            g.sample_rate
        );
        Ok(())
    }

    /// Stop playback
    pub fn stop_playback(&self) {
        let mut g = self.inner.write();
        g.is_playing = false;
        g.play_cursor = 0;
        println!("⏹️  Playback stopped");
    }

    /// Pull samples for playback (called from audio thread)
    /// Returns samples and whether playback is still active
    pub fn pull_playback(&self, count: usize) -> (Vec<f32>, bool) {
        let mut g = self.inner.write();

        if !g.is_playing || g.buffer.is_empty() {
            return (vec![0.0; count], false);
        }

        let mut out = vec![0.0f32; count];
        let available = g.buffer.len().saturating_sub(g.play_cursor);

        if available == 0 {
            // End of recording reached
            g.is_playing = false;
            g.play_cursor = 0;
            println!("⏹️  Playback finished (reached end)");
            return (out, false);
        }

        let to_copy = count.min(available);
        out[..to_copy].copy_from_slice(&g.buffer[g.play_cursor..g.play_cursor + to_copy]);

        // Calculate peak level in this chunk
        let peak = out[..to_copy]
            .iter()
            .map(|s| s.abs())
            .fold(0.0f32, f32::max);

        g.play_cursor += to_copy;

        // Log progress every ~1 second
        let progress_interval = g.sample_rate as usize;
        if g.play_cursor % progress_interval < count {
            let elapsed = g.play_cursor as f32 / g.sample_rate as f32;
            let total = g.buffer.len() as f32 / g.sample_rate as f32;
            println!(
                "⏯️  Playback: {:.1}s / {:.1}s (peak: {:.3})",
                elapsed, total, peak
            );
        }

        (out, g.is_playing)
    }

    /// Check if currently recording
    pub fn is_recording(&self) -> bool {
        self.inner.read().is_recording
    }

    /// Check if currently playing back
    pub fn is_playing(&self) -> bool {
        self.inner.read().is_playing
    }

    /// Get recording duration in seconds
    pub fn get_duration(&self) -> f32 {
        let g = self.inner.read();
        if g.buffer.is_empty() {
            return 0.0;
        }
        g.buffer.len() as f32 / g.sample_rate as f32
    }

    /// Get recording info
    pub fn get_info(&self) -> (usize, u32, f32) {
        let g = self.inner.read();
        let duration = if g.buffer.is_empty() {
            0.0
        } else {
            g.buffer.len() as f32 / g.sample_rate as f32
        };
        (g.buffer.len(), g.sample_rate, duration)
    }

    /// Save recording to WAV file
    pub fn save_to_wav(&self, path: &Path) -> Result<(), String> {
        let g = self.inner.read();

        if g.buffer.is_empty() {
            return Err("No recording to save".to_string());
        }

        // Write WAV file manually (no external dependencies)
        let mut file = File::create(path).map_err(|e| format!("Failed to create file: {}", e))?;

        let sample_rate = g.sample_rate;
        let num_samples = g.buffer.len() as u32;
        let num_channels = 1u16;
        let bits_per_sample = 16u16;
        let byte_rate = sample_rate * num_channels as u32 * (bits_per_sample / 8) as u32;
        let block_align = num_channels * (bits_per_sample / 8);
        let data_size = num_samples * num_channels as u32 * (bits_per_sample / 8) as u32;

        // RIFF header
        file.write_all(b"RIFF").map_err(|e| e.to_string())?;
        file.write_all(&(36 + data_size).to_le_bytes())
            .map_err(|e| e.to_string())?;
        file.write_all(b"WAVE").map_err(|e| e.to_string())?;

        // fmt chunk
        file.write_all(b"fmt ").map_err(|e| e.to_string())?;
        file.write_all(&16u32.to_le_bytes())
            .map_err(|e| e.to_string())?; // chunk size
        file.write_all(&1u16.to_le_bytes())
            .map_err(|e| e.to_string())?; // PCM format
        file.write_all(&num_channels.to_le_bytes())
            .map_err(|e| e.to_string())?;
        file.write_all(&sample_rate.to_le_bytes())
            .map_err(|e| e.to_string())?;
        file.write_all(&byte_rate.to_le_bytes())
            .map_err(|e| e.to_string())?;
        file.write_all(&block_align.to_le_bytes())
            .map_err(|e| e.to_string())?;
        file.write_all(&bits_per_sample.to_le_bytes())
            .map_err(|e| e.to_string())?;

        // data chunk
        file.write_all(b"data").map_err(|e| e.to_string())?;
        file.write_all(&data_size.to_le_bytes())
            .map_err(|e| e.to_string())?;

        // Convert f32 samples to i16 PCM
        for &sample in g.buffer.iter() {
            let clamped = sample.clamp(-1.0, 1.0);
            let i16_sample = (clamped * 32767.0) as i16;
            file.write_all(&i16_sample.to_le_bytes())
                .map_err(|e| e.to_string())?;
        }

        file.flush().map_err(|e| e.to_string())?;

        println!(
            "💾 Recording saved: {} ({:.2}s, {} samples)",
            path.display(),
            num_samples as f32 / sample_rate as f32,
            num_samples
        );

        Ok(())
    }

    /// Clear the recording buffer
    pub fn clear(&self) {
        let mut g = self.inner.write();
        g.buffer.clear();
        g.is_recording = false;
        g.is_playing = false;
        g.play_cursor = 0;
        println!("🗑️  Recording cleared");
    }
}
