use crate::audio_engine::UnifiedConfig;

pub struct DspProcessor {
    sample_rate: f32,
    eq_low_filter: BiquadFilter,
    eq_mid_filter: BiquadFilter,
    eq_high_filter: BiquadFilter,
    comp_envelope: f32,
    deesser_detector: BiquadFilter,
    deesser_envelope: f32,
    limiter_envelope: f32,
}

impl DspProcessor {
    pub fn new(sample_rate: f32) -> Self {
        Self {
            sample_rate,
            eq_low_filter: BiquadFilter::new_lowshelf(sample_rate, 200.0, 0.7, 0.0),
            eq_mid_filter: BiquadFilter::new_peaking(sample_rate, 1000.0, 1.0, 0.0),
            eq_high_filter: BiquadFilter::new_highshelf(sample_rate, 5000.0, 0.7, 0.0),
            comp_envelope: 0.0,
            deesser_detector: BiquadFilter::new_peaking(sample_rate, 6000.0, 2.0, 0.0),
            deesser_envelope: 0.0,
            limiter_envelope: 0.0,
        }
    }

    pub fn process(&mut self, input: &[f32], output: &mut [f32], config: &UnifiedConfig) {
        let len = input.len().min(output.len());

        for i in 0..len {
            let mut sample = input[i];

            if config.eq_enabled {
                self.eq_low_filter.update_gain(config.eq_low_gain);
                self.eq_mid_filter.update_gain(config.eq_mid_gain);
                self.eq_high_filter.update_gain(config.eq_high_gain);

                sample = self.eq_low_filter.process(sample);
                sample = self.eq_mid_filter.process(sample);
                sample = self.eq_high_filter.process(sample);
            }

            if config.comp_enabled {
                sample = self.compress(sample, config);
            }

            if config.deesser_enabled {
                sample = self.deess(sample, config);
            }

            if config.limiter_enabled {
                sample = self.limit(sample, config);
            }

            sample *= db_to_linear(config.output_gain);

            output[i] = sample.clamp(-1.0, 1.0);
        }

        if output.len() > len {
            for i in len..output.len() {
                output[i] = 0.0;
            }
        }
    }

    fn compress(&mut self, sample: f32, config: &UnifiedConfig) -> f32 {
        let threshold = db_to_linear(config.comp_threshold);
        let ratio = config.comp_ratio;
        let attack_coeff = (-1.0 / (config.comp_attack * 0.001 * self.sample_rate)).exp();
        let release_coeff = (-1.0 / (config.comp_release * 0.001 * self.sample_rate)).exp();

        let abs_sample = sample.abs();

        if abs_sample > self.comp_envelope {
            self.comp_envelope =
                attack_coeff * self.comp_envelope + (1.0 - attack_coeff) * abs_sample;
        } else {
            self.comp_envelope =
                release_coeff * self.comp_envelope + (1.0 - release_coeff) * abs_sample;
        }

        // Compute the compression gain reduction (1.0 = no reduction)
        let compression_gain = if self.comp_envelope > threshold {
            let over = self.comp_envelope / threshold;
            over.powf(1.0 / ratio - 1.0)
        } else {
            1.0
        };

        // Makeup gain is ALWAYS applied (constant), not only when above threshold.
        // Previously it was inside the `if above threshold` block, so quiet voice
        // received zero makeup gain and stayed at mic level (-20 to -40 dBFS).
        // Standard makeup gain formula: threshold_dB * (1/ratio - 1)
        // e.g. threshold=-20dB, ratio=3 → makeup = -20 * (0.333-1) = +13.3dB * 0.5 = +6.6dB
        let makeup_db = -config.comp_threshold * (1.0 - 1.0 / ratio) * 0.5;
        let makeup_gain = db_to_linear(makeup_db);

        sample * compression_gain * makeup_gain
    }

    fn deess(&mut self, sample: f32, config: &UnifiedConfig) -> f32 {
        // FIX: Sync the detector filter frequency to the configured value.
        // Previously it was stuck at the 6000 Hz it was initialized with,
        // making the "Frequency" slider in the UI have zero effect.
        self.deesser_detector
            .update_frequency(config.deesser_frequency);

        let detected = self.deesser_detector.process(sample);
        let abs_detected = detected.abs();

        let attack_coeff = 0.9;
        let release_coeff = 0.999;

        if abs_detected > self.deesser_envelope {
            self.deesser_envelope =
                attack_coeff * self.deesser_envelope + (1.0 - attack_coeff) * abs_detected;
        } else {
            self.deesser_envelope =
                release_coeff * self.deesser_envelope + (1.0 - release_coeff) * abs_detected;
        }

        let threshold = db_to_linear(config.deesser_threshold);

        if self.deesser_envelope > threshold {
            // Gentler reduction curve: only attenuate the excess above threshold,
            // not the entire signal. Previously `sample * (0.5 + 0.5 * reduction)`
            // meant even a tiny overshoot cut the full sample by up to 50%.
            let reduction_db = 20.0 * (threshold / self.deesser_envelope).log10();
            let gain = db_to_linear(reduction_db.max(-12.0)); // max 12dB de-essing
            sample * gain
        } else {
            sample
        }
    }

    fn limit(&mut self, sample: f32, config: &UnifiedConfig) -> f32 {
        let threshold = db_to_linear(config.limiter_threshold);
        let release_coeff = (-1.0 / (config.limiter_release * 0.001 * self.sample_rate)).exp();

        let abs_sample = sample.abs();

        if abs_sample > self.limiter_envelope {
            self.limiter_envelope = abs_sample;
        } else {
            self.limiter_envelope =
                release_coeff * self.limiter_envelope + (1.0 - release_coeff) * abs_sample;
        }

        if self.limiter_envelope > threshold {
            sample * (threshold / self.limiter_envelope)
        } else {
            sample
        }
    }
}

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
    sample_rate: f32,
    frequency: f32,
    q: f32,
    gain_db: f32,
    filter_type: FilterType,
}

#[derive(Clone, Copy)]
enum FilterType {
    LowShelf,
    HighShelf,
    Peaking,
}

impl BiquadFilter {
    fn new_lowshelf(sample_rate: f32, frequency: f32, q: f32, gain_db: f32) -> Self {
        let mut filter = Self {
            b0: 0.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
            sample_rate,
            frequency,
            q,
            gain_db,
            filter_type: FilterType::LowShelf,
        };
        filter.calculate_coefficients();
        filter
    }

    fn new_highshelf(sample_rate: f32, frequency: f32, q: f32, gain_db: f32) -> Self {
        let mut filter = Self {
            b0: 0.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
            sample_rate,
            frequency,
            q,
            gain_db,
            filter_type: FilterType::HighShelf,
        };
        filter.calculate_coefficients();
        filter
    }

    fn new_peaking(sample_rate: f32, frequency: f32, q: f32, gain_db: f32) -> Self {
        let mut filter = Self {
            b0: 0.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
            sample_rate,
            frequency,
            q,
            gain_db,
            filter_type: FilterType::Peaking,
        };
        filter.calculate_coefficients();
        filter
    }

    fn update_gain(&mut self, gain_db: f32) {
        if (self.gain_db - gain_db).abs() > 0.01 {
            self.gain_db = gain_db;
            self.calculate_coefficients();
        }
    }

    fn update_frequency(&mut self, frequency: f32) {
        // FIX: Allow runtime frequency changes on the filter.
        // Previously only gain was updateable; frequency was fixed at construction time.
        if (self.frequency - frequency).abs() > 1.0 {
            self.frequency = frequency;
            self.calculate_coefficients();
        }
    }

    fn calculate_coefficients(&mut self) {
        use std::f32::consts::PI;

        let w0 = 2.0 * PI * self.frequency / self.sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let a = 10_f32.powf(self.gain_db / 40.0);
        let alpha = sin_w0 / (2.0 * self.q);

        match self.filter_type {
            FilterType::LowShelf => {
                let sqrt_a = a.sqrt();
                self.b0 = a * ((a + 1.0) - (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha);
                self.b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0);
                self.b2 = a * ((a + 1.0) - (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha);
                let a0 = (a + 1.0) + (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha;
                self.a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0) / a0;
                self.a2 = ((a + 1.0) + (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha) / a0;
                self.b0 /= a0;
                self.b1 /= a0;
                self.b2 /= a0;
            }
            FilterType::HighShelf => {
                let sqrt_a = a.sqrt();
                self.b0 = a * ((a + 1.0) + (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha);
                self.b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0);
                self.b2 = a * ((a + 1.0) + (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha);
                let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha;
                self.a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cos_w0) / a0;
                self.a2 = ((a + 1.0) - (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha) / a0;
                self.b0 /= a0;
                self.b1 /= a0;
                self.b2 /= a0;
            }
            FilterType::Peaking => {
                self.b0 = 1.0 + alpha * a;
                self.b1 = -2.0 * cos_w0;
                self.b2 = 1.0 - alpha * a;
                let a0 = 1.0 + alpha / a;
                self.a1 = -2.0 * cos_w0 / a0;
                self.a2 = (1.0 - alpha / a) / a0;
                self.b0 /= a0;
                self.b1 /= a0;
                self.b2 /= a0;
            }
        }
    }

    fn process(&mut self, input: f32) -> f32 {
        let output = self.b0 * input + self.b1 * self.x1 + self.b2 * self.x2
            - self.a1 * self.y1
            - self.a2 * self.y2;

        self.x2 = self.x1;
        self.x1 = input;
        self.y2 = self.y1;
        self.y1 = output;

        output
    }
}

fn db_to_linear(db: f32) -> f32 {
    10_f32.powf(db / 20.0)
}
