use nnnoiseless::DenoiseState;
use std::collections::VecDeque;

const FRAME_SIZE: usize = 480;
const SAMPLE_RATE: u32 = 48000;

const MEDIAN_WINDOW_SIZE: usize = 7;

// ---------------------------------------------------------------------------
// VAD thresholds — driven by RNNoise speech probability (0.0–1.0), not
// harmonicity.  RNNoise is trained on speech vs. everything-else, so it
// correctly rejects music, fans, and keyboard noise that a harmonicity heuristic
// would happily accept (music is also harmonic).
//
// Hysteresis: a higher threshold to OPEN the gate, a lower one to HOLD it open.
// This keeps fricatives / breathy syllables from closing the gate mid-word.
// ---------------------------------------------------------------------------
const VAD_OPEN_PROB: f32 = 0.66; // stays strict enough for bleed, but avoids over-cutting words
const VAD_HOLD_PROB: f32 = 0.44; // more forgiving once speech is already open

// Confirm voice across N consecutive frames before opening gate.
// 4 frames = 40ms — long enough to reject any keyboard/mouse transient
// (< 30ms) while still catching the very start of a word cleanly.
const VOICE_CONFIRM_FRAMES: usize = 2;

// Hold gate open for this many silent frames after speech stops.
// 40 frames = 400ms — bridges natural pauses between words/sentences.
const VOICE_RELEASE_FRAMES: usize = 36;

// ---------------------------------------------------------------------------
// Frame-level transient guard (peak/RMS ratio).
// A keyboard strike or mouse click produces a short burst where the peak is
// many times higher than the frame RMS.  Voiced speech has a much lower
// peak/RMS ratio because the energy is spread across the whole frame.
//
// If peak/RMS > TRANSIENT_PEAK_RMS_RATIO the frame is treated as a transient
// and is NOT allowed to open (or hold open) the voice gate, even if RNNoise
// mistakenly scores it as speech.
// ---------------------------------------------------------------------------
const TRANSIENT_PEAK_RMS_RATIO: f32 = 12.0; // tune 10–16 to taste

// ---------------------------------------------------------------------------
// Auto-mute: mic hard-mutes after 5 s of continuous silence.
// Re-opens immediately on first voiced frame — no startup delay.
// 500 frames x 10ms/frame = 5000 ms
// ---------------------------------------------------------------------------
const AUTO_MUTE_SILENCE_FRAMES: usize = 500;

// Gate smoothing
const GATE_FADE_IN_MS: u32 = 5;
const GATE_FADE_OUT_MS: u32 = 300;

// Post-processing filters
const HPF_CUTOFF: f32 = 100.0;
const LPF_CUTOFF: f32 = 9000.0;
const PRESENCE_FREQ: f32 = 3200.0;
const PRESENCE_DB: f32 = 3.0;

// AGC — target -10 dBFS for broadcast-ready loudness.
const TARGET_RMS: f32 = 0.22;
const AGC_MAX_GAIN: f32 = 4.0;
const AGC_MIN_GAIN: f32 = 1.0;

const LIMITER_THRESHOLD: f32 = 0.82;

// ---------------------------------------------------------------------------
// Click/transient suppressor (sample-wise impulse attenuation).
// Catches single-sample impulse spikes (pops, static) that the median filter
// may pass.  The frame-level peak/RMS guard handles wider bursts like keyboard.
// ---------------------------------------------------------------------------
const CLICK_RATIO_THRESHOLD: f32 = 6.0;
const CLICK_HOLD_SAMPLES: usize = 96; // ~2ms at 48 kHz

// ---------------------------------------------------------------------------
// RNNoise scale factor.
// nnnoiseless::DenoiseState::process_frame expects 16-bit PCM range
// (-32768 ... 32767) stored as f32, NOT normalized -1...1.
// We keep the entire pipeline in -1...1 and convert only at the RNNoise
// boundary to avoid surprising every other stage.
// ---------------------------------------------------------------------------
const RNNOISE_SCALE: f32 = 32768.0;

// ---------------------------------------------------------------------------
// Adaptive speech-isolation gate.
//
// RNNoise can tell "speech-like" vs "not speech", but it cannot know whether
// that speech is the close speaker or a TV / people talking in the room.
// These thresholds require speech to sit clearly above the learned room-noise
// floor before the mic is allowed to open, which strongly reduces far-field
// bleed while keeping close speech usable.
// ---------------------------------------------------------------------------
const NOISE_FLOOR_MIN_RMS: f32 = 0.0035;
const ISOLATION_OPEN_MULTIPLIER: f32 = 2.4;
const ISOLATION_HOLD_MULTIPLIER: f32 = 1.55;
const ISOLATION_OPEN_MIN_RMS: f32 = 0.0065;
const ISOLATION_HOLD_MIN_RMS: f32 = 0.0038;

// Keep a tiny residual floor instead of slamming fully to digital zero.
// This sounds much less robotic while still heavily attenuating room bleed.
const GATE_FLOOR_GAIN: f32 = 0.03;

pub struct NoiseSuppressionService {
    median_filter: MedianFilter,
    click_suppressor: ClickSuppressor,
    denoise: Box<DenoiseState>,
    resampler: Resampler,
    dc_blocker: DcBlocker,
    hpf: BiquadFilter,
    lpf: BiquadFilter,
    presence: BiquadFilter,
    speech_isolation: SpeechIsolation,
    voice_confidence: VoiceConfidence,
    gate: SmoothGate,
    auto_mute: AutoMute,
    agc: Agc,
    limiter: Limiter,
    buffer: Vec<f32>,
    denoised_frame: Vec<f32>,
    input_sample_rate: u32,
    // Warm-up: discard the very first RNNoise output frame.  The RNNoise
    // model has an internal fade-in that makes the first frame quieter than
    // expected; discarding it prevents a faint "thud" on startup.
    rnnoise_warmed_up: bool,
}

impl NoiseSuppressionService {
    pub fn new(input_sr: u32) -> Self {
        println!(
            "Initializing enhanced noise suppression - {}Hz -> {}Hz",
            input_sr, SAMPLE_RATE
        );

        Self {
            median_filter: MedianFilter::new(MEDIAN_WINDOW_SIZE),
            click_suppressor: ClickSuppressor::new(),
            denoise: DenoiseState::new(),
            resampler: Resampler::new(input_sr, SAMPLE_RATE),
            dc_blocker: DcBlocker::new(),
            hpf: BiquadFilter::new_highpass(HPF_CUTOFF, SAMPLE_RATE as f32, 0.707),
            lpf: BiquadFilter::new_lowpass(LPF_CUTOFF, SAMPLE_RATE as f32, 0.707),
            presence: BiquadFilter::new_peaking(
                PRESENCE_FREQ,
                SAMPLE_RATE as f32,
                PRESENCE_DB,
                1.5,
            ),
            speech_isolation: SpeechIsolation::new(),
            voice_confidence: VoiceConfidence::new(),
            gate: SmoothGate::new(),
            auto_mute: AutoMute::new(),
            agc: Agc::new(),
            limiter: Limiter::new(),
            buffer: Vec::with_capacity(FRAME_SIZE * 2),
            denoised_frame: vec![0.0f32; FRAME_SIZE],
            input_sample_rate: input_sr,
            rnnoise_warmed_up: false,
        }
    }

    pub fn process(&mut self, input: &[f32]) -> Vec<f32> {
        // Resample to 48 kHz if the caller delivers a different rate.
        let resampled = if self.input_sample_rate != SAMPLE_RATE {
            self.resampler.resample(input)
        } else {
            input.to_vec()
        };

        self.buffer.extend_from_slice(&resampled);
        let mut output = Vec::new();

        while self.buffer.len() >= FRAME_SIZE {
            let mut frame: Vec<f32> = self.buffer.drain(..FRAME_SIZE).collect();
            if frame.len() != FRAME_SIZE {
                continue;
            }

            // -----------------------------------------------------------
            // STAGE 1: Pre-clean (operates in -1...1 domain)
            // -----------------------------------------------------------
            // Median filter removes isolated noise spikes / bit errors.
            self.median_filter.process_block(&mut frame);
            // DC blocker removes low-frequency drift from mic cables / ADC bias.
            self.dc_blocker.process_block(&mut frame);
            // Sample-wise click suppressor attenuates single-sample impulse spikes.
            // Returns true if any impulse was detected so we can block the gate.
            let sample_click = self.click_suppressor.process_block(&mut frame);

            // -----------------------------------------------------------
            // STAGE 2: Frame-level transient guard
            //
            // Keyboard/mouse events are multi-millisecond bursts.  A sample-
            // wise suppressor misses them because energy is spread across many
            // samples.  The peak/RMS ratio catches the burst as a whole:
            // a voice frame has ratio ~3-6; a key strike jumps to 15-25+.
            // -----------------------------------------------------------
            let transient = sample_click || frame_is_transient(&frame);

            // -----------------------------------------------------------
            // STAGE 3: RNNoise deep denoising + speech probability
            //
            // FIX: Scale to i16 range before handing to RNNoise; scale back
            // afterwards.  Passing -1...1 directly makes RNNoise see everything
            // as near-silence — internal VAD / features become completely
            // unreliable (root cause of "music opens mic" and "voice cut").
            // -----------------------------------------------------------
            let mut rn_in = frame.clone();
            for s in rn_in.iter_mut() {
                *s *= RNNOISE_SCALE;
            }

            self.denoised_frame.fill(0.0);
            let vad_prob = self.denoise.process_frame(&mut self.denoised_frame, &rn_in);

            // Scale denoised output back to -1...1.
            for s in self.denoised_frame.iter_mut() {
                *s /= RNNOISE_SCALE;
            }

            // Discard the first RNNoise output frame (internal model fade-in).
            if !self.rnnoise_warmed_up {
                self.rnnoise_warmed_up = true;
                output.extend_from_slice(&vec![0.0f32; FRAME_SIZE]);
                continue;
            }

            let level_ok = self.speech_isolation.allows(
                &self.denoised_frame,
                vad_prob,
                transient,
                self.voice_confidence.is_active(),
            );

            // -----------------------------------------------------------
            // STAGE 4: Voice decision
            //
            // FIX: Use RNNoise speech probability instead of harmonicity.
            // RNNoise is trained to distinguish speech from everything else —
            // music, noise, keyboard sounds — which a harmonicity metric cannot
            // do reliably (music is also harmonic).
            //
            // The transient guard overrides everything: if the frame looks like
            // an impulse burst it is never allowed to open or hold the gate.
            // -----------------------------------------------------------
            let is_voice = if transient {
                // Transient frame — never counts as voice regardless of vad_prob.
                // Prevents a loud key strike from reopening a closing gate.
                self.voice_confidence.update_transient();
                false
            } else {
                self.voice_confidence.update(vad_prob, level_ok)
            };

            let gate_target = if is_voice {
                1.0
            } else if level_ok {
                let softness =
                    ((vad_prob - VAD_HOLD_PROB) / (VAD_OPEN_PROB - VAD_HOLD_PROB)).clamp(0.0, 1.0);
                (0.35f32 + 0.55f32 * softness).clamp(GATE_FLOOR_GAIN, 1.0)
            } else {
                GATE_FLOOR_GAIN
            };

            // -----------------------------------------------------------
            // STAGE 5: Auto-mute (5-second idle silence)
            // -----------------------------------------------------------
            let mic_open = self.auto_mute.update(is_voice);
            if !mic_open {
                output.extend_from_slice(&vec![0.0f32; FRAME_SIZE]);
                continue;
            }

            // -----------------------------------------------------------
            // STAGE 6: Voice gate — smoothly closes when speech stops.
            // -----------------------------------------------------------
            self.gate
                .process_block(&mut self.denoised_frame, gate_target);

            // Fast-path: skip DSP chain when gate is fully closed.
            if self.denoised_frame.iter().all(|&s| s.abs() < 0.0005) {
                output.extend_from_slice(&vec![0.0f32; FRAME_SIZE]);
                continue;
            }

            let mut final_clean = self.denoised_frame.clone();

            // -----------------------------------------------------------
            // STAGE 7: Post filters
            // -----------------------------------------------------------
            self.hpf.process_block(&mut final_clean); // cut rumble < 80 Hz
            self.lpf.process_block(&mut final_clean); // cut harshness > 12 kHz
            self.presence.process_block(&mut final_clean); // +4.5 dB presence boost

            // -----------------------------------------------------------
            // STAGE 8: Dynamics
            // -----------------------------------------------------------
            self.agc.process(&mut final_clean); // bring quiet voice to target RMS
            self.limiter.process(&mut final_clean); // safety ceiling at 0.9

            output.extend_from_slice(&final_clean);
        }

        output
    }

    /// True when the mic is passing audio.  Drive a UI tally/indicator from this.
    pub fn is_mic_open(&self) -> bool {
        self.auto_mute.is_open()
    }
}

// ---------------------------------------------------------------------------
// Frame-level transient guard
//
// Returns true when the frame peak-to-RMS ratio exceeds the threshold,
// indicating a short burst (keyboard, mouse click, cable bump) rather than
// sustained speech.  Voice typically lands at ratio 3-6; transients 12-30+.
// ---------------------------------------------------------------------------
fn frame_is_transient(frame: &[f32]) -> bool {
    let r = rms(frame);
    if r < 1e-6 {
        return false; // silence is not a transient
    }
    let peak = frame.iter().map(|x| x.abs()).fold(0.0f32, f32::max);
    (peak / r) > TRANSIENT_PEAK_RMS_RATIO
}

// ---------------------------------------------------------------------------
// Click / Transient Suppressor (sample-wise)
//
// Catches single-sample impulse spikes (static, pops).  Works sample-by-sample
// so it misses wider bursts — the frame-level guard above handles those.
// Returns true if any sample in the block triggered suppression.
// ---------------------------------------------------------------------------
struct ClickSuppressor {
    rms_envelope: f32,
    hold_counter: usize,
}

impl ClickSuppressor {
    fn new() -> Self {
        Self {
            rms_envelope: 0.0,
            hold_counter: 0,
        }
    }

    /// Suppresses clicks in-place.  Returns true if any click was detected.
    fn process_block(&mut self, samples: &mut [f32]) -> bool {
        let mut click_seen = false;

        for s in samples.iter_mut() {
            let abs = s.abs();

            // Slow-tracking RMS envelope: fast attack follows speech level,
            // very slow release so pauses don't zero the reference level.
            if abs > self.rms_envelope {
                self.rms_envelope = self.rms_envelope * 0.99 + abs * 0.01;
            } else {
                self.rms_envelope = self.rms_envelope * 0.9998 + abs * 0.0002;
            }

            let is_click =
                self.rms_envelope > 0.001 && abs > self.rms_envelope * CLICK_RATIO_THRESHOLD;

            if is_click {
                self.hold_counter = CLICK_HOLD_SAMPLES;
                click_seen = true;
            }

            if self.hold_counter > 0 {
                // Quadratic fade — no hard step to 0, no "tick" artefact.
                let t = self.hold_counter as f32 / CLICK_HOLD_SAMPLES as f32;
                let shaped = t * t;
                *s *= 0.02 + 0.98 * (1.0 - shaped);
                self.hold_counter -= 1;
            }
        }

        click_seen
    }
}

// ---------------------------------------------------------------------------
// Auto-Mute
//
// Mutes the mic completely after AUTO_MUTE_SILENCE_FRAMES of continuous
// silence (~5 s).  Re-opens instantly on the first voiced frame.
// Starts OPEN so the first word is never clipped while VAD warms up.
// ---------------------------------------------------------------------------
struct AutoMute {
    silence_frame_count: usize,
    is_open: bool,
}

impl AutoMute {
    fn new() -> Self {
        Self {
            silence_frame_count: 0,
            is_open: true, // start open; mute closes itself after 5 s of silence
        }
    }

    fn update(&mut self, voice_detected: bool) -> bool {
        if voice_detected {
            self.silence_frame_count = 0;
            if !self.is_open {
                println!("Mic opened - voice detected");
                self.is_open = true;
            }
        } else {
            self.silence_frame_count += 1;
            if self.is_open && self.silence_frame_count >= AUTO_MUTE_SILENCE_FRAMES {
                println!("Mic auto-muted - no voice for 5 seconds");
                self.is_open = false;
            }
        }
        self.is_open
    }

    fn is_open(&self) -> bool {
        self.is_open
    }
}

// ---------------------------------------------------------------------------
// Voice Confidence (hysteresis state machine)
//
// Consumes the vad_prob returned by RNNoise (replaces old harmonicity detect).
//
// Two thresholds implement hysteresis:
//   VAD_OPEN_PROB  - must be reached to START a voice segment
//   VAD_HOLD_PROB  - just needs to be maintained to CONTINUE a voice segment
//
// Keeps the gate open through fricatives, breathiness, and short dips between
// syllables without letting steady-state noise or music leak through.
// ---------------------------------------------------------------------------
struct VoiceConfidence {
    voice_frames: usize,
    silence_frames: usize,
    is_active: bool,
}

impl VoiceConfidence {
    fn new() -> Self {
        Self {
            voice_frames: 0,
            silence_frames: 0,
            is_active: false,
        }
    }

    /// Normal update — call with the RNNoise vad_prob for this frame.
    fn update(&mut self, vad_prob: f32, level_ok: bool) -> bool {
        // Hysteresis: opening requires VAD_OPEN_PROB, staying open only VAD_HOLD_PROB.
        let passes = level_ok
            && if self.is_active {
                vad_prob > VAD_HOLD_PROB
            } else {
                vad_prob > VAD_OPEN_PROB
            };

        if passes {
            self.voice_frames += 1;
            self.silence_frames = 0;
        } else {
            self.silence_frames += 1;
            self.voice_frames = 0;
        }

        if !self.is_active && self.voice_frames >= VOICE_CONFIRM_FRAMES {
            self.is_active = true;
        }
        if self.is_active && self.silence_frames >= VOICE_RELEASE_FRAMES {
            self.is_active = false;
        }

        self.is_active
    }

    /// Call instead of update() when the frame was flagged as a transient.
    /// Resets the voice counter so a burst of clicks can never accumulate
    /// enough confirmed frames to open the gate.
    fn update_transient(&mut self) {
        self.voice_frames = 0;
        self.silence_frames += 1;
        if self.is_active && self.silence_frames >= VOICE_RELEASE_FRAMES {
            self.is_active = false;
        }
    }

    fn is_active(&self) -> bool {
        self.is_active
    }
}

struct SpeechIsolation {
    noise_floor: f32,
}

impl SpeechIsolation {
    fn new() -> Self {
        Self {
            noise_floor: NOISE_FLOOR_MIN_RMS,
        }
    }

    fn allows(
        &mut self,
        frame: &[f32],
        vad_prob: f32,
        transient: bool,
        voice_active: bool,
    ) -> bool {
        let frame_rms = rms(frame);

        let looks_like_background = transient
            || vad_prob
                < if voice_active {
                    VAD_HOLD_PROB
                } else {
                    VAD_OPEN_PROB
                }
            || frame_rms < self.noise_floor * 1.6;

        if looks_like_background {
            self.update_noise_floor(frame_rms);
        } else {
            // Let the learned floor follow the room very slowly so it adapts
            // without one loud event reclassifying the whole environment.
            self.noise_floor += (frame_rms - self.noise_floor) * 0.001;
        }

        let learned_floor = self.noise_floor.max(NOISE_FLOOR_MIN_RMS);
        let threshold = if voice_active {
            (learned_floor * ISOLATION_HOLD_MULTIPLIER).max(ISOLATION_HOLD_MIN_RMS)
        } else {
            (learned_floor * ISOLATION_OPEN_MULTIPLIER).max(ISOLATION_OPEN_MIN_RMS)
        };

        frame_rms >= threshold
    }

    fn update_noise_floor(&mut self, frame_rms: f32) {
        let rate = if frame_rms < self.noise_floor {
            0.08
        } else {
            0.005
        };
        self.noise_floor += (frame_rms - self.noise_floor) * rate;
        self.noise_floor = self.noise_floor.max(NOISE_FLOOR_MIN_RMS);
    }
}

// ---------------------------------------------------------------------------
// Supporting DSP structures
// ---------------------------------------------------------------------------

struct MedianFilter {
    window: VecDeque<f32>,
    window_size: usize,
}

impl MedianFilter {
    fn new(window_size: usize) -> Self {
        assert!(window_size % 2 == 1, "Window size must be odd");
        Self {
            window: VecDeque::with_capacity(window_size),
            window_size,
        }
    }

    fn process(&mut self, sample: f32) -> f32 {
        self.window.push_back(sample);
        if self.window.len() > self.window_size {
            self.window.pop_front();
        }
        if self.window.len() < self.window_size {
            return sample;
        }

        let mut sorted: Vec<f32> = self.window.iter().copied().collect();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let median = sorted[self.window_size / 2];

        let center_idx = self.window_size / 2;
        let center = self.window[center_idx];
        let deviation = (center - median).abs();
        let threshold = if center.abs() > 0.03 { 0.015 } else { 0.025 };

        if deviation > threshold {
            median
        } else {
            center
        }
    }

    fn process_block(&mut self, samples: &mut [f32]) {
        for s in samples.iter_mut() {
            *s = self.process(*s);
        }
    }
}

struct Resampler {
    input_rate: f32,
    output_rate: f32,
    buffer: Vec<f32>,
    position: f32,
}

impl Resampler {
    fn new(input_rate: u32, output_rate: u32) -> Self {
        Self {
            input_rate: input_rate as f32,
            output_rate: output_rate as f32,
            buffer: Vec::new(),
            position: 0.0,
        }
    }

    fn resample(&mut self, input: &[f32]) -> Vec<f32> {
        self.buffer.extend_from_slice(input);
        let ratio = self.input_rate / self.output_rate;
        let mut output = Vec::new();

        while self.position + 1.0 < self.buffer.len() as f32 {
            let idx = self.position as usize;
            let frac = self.position - idx as f32;
            if idx + 1 < self.buffer.len() {
                output.push(self.buffer[idx] * (1.0 - frac) + self.buffer[idx + 1] * frac);
            }
            self.position += ratio;
        }

        let consumed = self.position as usize;
        if consumed > 0 && consumed <= self.buffer.len() {
            self.buffer.drain(..consumed);
            self.position -= consumed as f32;
        }
        output
    }
}

struct DcBlocker {
    x1: f32,
    y1: f32,
}

impl DcBlocker {
    fn new() -> Self {
        Self { x1: 0.0, y1: 0.0 }
    }

    fn process_block(&mut self, samples: &mut [f32]) {
        for s in samples.iter_mut() {
            let y = *s - self.x1 + 0.995 * self.y1;
            self.x1 = *s;
            self.y1 = y;
            *s = y;
        }
    }
}

#[derive(Clone)]
struct BiquadFilter {
    b0: f32,
    b1: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    x1: f32,
    x2: f32,
    y1: f32,
    y2: f32,
}

impl BiquadFilter {
    fn new_highpass(cutoff: f32, sr: f32, q: f32) -> Self {
        let w0 = 2.0 * std::f32::consts::PI * cutoff / sr;
        let (cos_w0, sin_w0) = (w0.cos(), w0.sin());
        let alpha = sin_w0 / (2.0 * q);
        let a0 = 1.0 + alpha;
        Self {
            b0: (1.0 + cos_w0) / (2.0 * a0),
            b1: -(1.0 + cos_w0) / a0,
            b2: (1.0 + cos_w0) / (2.0 * a0),
            a1: -2.0 * cos_w0 / a0,
            a2: (1.0 - alpha) / a0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        }
    }

    fn new_lowpass(cutoff: f32, sr: f32, q: f32) -> Self {
        let w0 = 2.0 * std::f32::consts::PI * cutoff / sr;
        let (cos_w0, sin_w0) = (w0.cos(), w0.sin());
        let alpha = sin_w0 / (2.0 * q);
        let a0 = 1.0 + alpha;
        Self {
            b0: (1.0 - cos_w0) / (2.0 * a0),
            b1: (1.0 - cos_w0) / a0,
            b2: (1.0 - cos_w0) / (2.0 * a0),
            a1: -2.0 * cos_w0 / a0,
            a2: (1.0 - alpha) / a0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        }
    }

    fn new_peaking(freq: f32, sr: f32, gain_db: f32, q: f32) -> Self {
        let w0 = 2.0 * std::f32::consts::PI * freq / sr;
        let (cos_w0, sin_w0) = (w0.cos(), w0.sin());
        let a = 10.0_f32.powf(gain_db / 40.0);
        let alpha = sin_w0 / (2.0 * q);
        let a0 = 1.0 + alpha / a;
        Self {
            b0: (1.0 + alpha * a) / a0,
            b1: -2.0 * cos_w0 / a0,
            b2: (1.0 - alpha * a) / a0,
            a1: -2.0 * cos_w0 / a0,
            a2: (1.0 - alpha / a) / a0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        }
    }

    fn process(&mut self, input: f32) -> f32 {
        let out = self.b0 * input + self.b1 * self.x1 + self.b2 * self.x2
            - self.a1 * self.y1
            - self.a2 * self.y2;
        self.x2 = self.x1;
        self.x1 = input;
        self.y2 = self.y1;
        self.y1 = out;
        out
    }

    fn process_block(&mut self, samples: &mut [f32]) {
        for s in samples.iter_mut() {
            *s = self.process(*s);
        }
    }
}

struct SmoothGate {
    gain: f32,
    attack_coeff: f32,
    release_coeff: f32,
}

impl SmoothGate {
    fn new() -> Self {
        let sr = SAMPLE_RATE as f32;
        let attack_coeff = (-1.0 / (GATE_FADE_IN_MS as f32 * 0.001 * sr)).exp();
        let release_coeff = (-1.0 / (GATE_FADE_OUT_MS as f32 * 0.001 * sr)).exp();
        Self {
            gain: GATE_FLOOR_GAIN,
            attack_coeff,
            release_coeff,
        }
    }

    fn process_sample(&mut self, target_gain: f32) -> f32 {
        let target = target_gain.clamp(GATE_FLOOR_GAIN, 1.0);
        let coeff = if target > self.gain {
            self.attack_coeff
        } else {
            self.release_coeff
        };
        self.gain = coeff * self.gain + (1.0 - coeff) * target;
        // Smoothstep — prevents audible zipper noise at gate transitions.
        let t = ((self.gain - GATE_FLOOR_GAIN) / (1.0 - GATE_FLOOR_GAIN)).clamp(0.0, 1.0);
        let shaped = t * t * (3.0 - 2.0 * t);
        GATE_FLOOR_GAIN + (1.0 - GATE_FLOOR_GAIN) * shaped
    }

    fn process_block(&mut self, samples: &mut [f32], target_gain: f32) {
        for s in samples.iter_mut() {
            *s *= self.process_sample(target_gain);
        }
    }
}

struct Agc {
    gain: f32,
    envelope: f32,
}

impl Agc {
    fn new() -> Self {
        Self {
            gain: 1.0,
            envelope: 0.0,
        }
    }

    fn process(&mut self, samples: &mut [f32]) {
        if rms(samples) < 0.001 {
            return;
        }

        for s in samples.iter_mut() {
            let abs_val = s.abs();
            // Fast attack / slow release keeps gain stable across syllables.
            if abs_val > self.envelope {
                self.envelope += (abs_val - self.envelope) * 0.01;
            } else {
                self.envelope += (abs_val - self.envelope) * 0.0005;
            }

            let target = if self.envelope > 0.001 {
                (TARGET_RMS / self.envelope).clamp(AGC_MIN_GAIN, AGC_MAX_GAIN)
            } else {
                1.0
            };
            self.gain += (target - self.gain) * 0.015;
            *s *= self.gain;
        }
    }
}

struct Limiter {
    envelope: f32,
}

impl Limiter {
    fn new() -> Self {
        Self { envelope: 0.0 }
    }

    fn process(&mut self, samples: &mut [f32]) {
        let attack = 0.95;
        let release = 0.9995;
        for s in samples.iter_mut() {
            let abs_val = s.abs();
            if abs_val > self.envelope {
                self.envelope = abs_val * attack + self.envelope * (1.0 - attack);
            } else {
                self.envelope *= release;
            }
            if self.envelope > LIMITER_THRESHOLD {
                *s *= LIMITER_THRESHOLD / self.envelope;
            }
        }
    }
}

fn rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum: f32 = samples.iter().map(|x| x * x).sum();
    (sum / samples.len() as f32).sqrt()
}
