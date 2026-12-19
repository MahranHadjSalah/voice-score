"""
voice_analyzer.py — AI-powered voice analysis engine
Uses OpenAI Whisper (word-level timestamps) + librosa for acoustic features.

Outputs:
  • Full transcription with per-word timestamps & stop/pause times
  • Hesitation word detection (uh, um, hmm …) with timestamps
  • Emotion: happy / sad / angry / calm / energetic / neutral
  • DSP recommendations + config for a Rust/audio processor
"""

import whisper
import librosa
import numpy as np
import soundfile as sf
from typing import Dict, List, Tuple, Any, Optional
import os
import warnings

warnings.filterwarnings("ignore")


# ---------------------------------------------------------------------------
# Hesitation / filler vocabulary (multilingual)
# ---------------------------------------------------------------------------
HESITATION_WORDS = {
    "uh", "um", "er", "ah",          # English
    "hmm", "hm", "mmm",              # universal
    "euh", "hum", "bah", "ben",      # French
    "eee", "aaa",                    # generic
}


class VoiceAnalyzer:
    """
    Full voice-analysis pipeline.

    analyze(file_path) → dict with:
        duration_seconds, sample_rate,
        transcription (str),
        words (list of word-level dicts with start/end/is_hesitation),
        stop_times (list of pause dicts with start/end/duration),
        emotion (dict),
        features (dict),
        scores (dict),
        recommendations (list),
        dsp_config (dict)
    """

    def __init__(self, model_size: str = "base"):
        print(f"Loading Whisper '{model_size}' model...")
        self.whisper_model = whisper.load_model(model_size)
        print("Whisper model loaded successfully")
        self._check_ffmpeg()

    def _check_ffmpeg(self):
        """Warn loudly on startup if FFmpeg is missing — it is required for MP3/M4A."""
        import shutil
        if shutil.which("ffmpeg") is None:
            print(
                "\n" + "="*60 + "\n"
                "WARNING: ffmpeg is NOT found on PATH.\n"
                "Whisper cannot decode MP3, M4A, or OGG files without it.\n"
                "Install FFmpeg and add it to your system PATH:\n"
                "  Windows: https://www.gyan.dev/ffmpeg/builds/\n"
                "           (download, extract, add bin/ folder to PATH)\n"
                "  Or use: pip install imageio[ffmpeg]\n"
                "WAV files will still work without FFmpeg.\n"
                + "="*60 + "\n"
            )
        else:
            import subprocess
            try:
                v = subprocess.check_output(["ffmpeg", "-version"], stderr=subprocess.STDOUT)
                print(f"FFmpeg found ({v.decode().splitlines()[0]})")
            except Exception:
                print("FFmpeg found on PATH")

    # =========================================================================
    # PUBLIC ENTRY POINT
    # =========================================================================

    def analyze(self, file_path: str) -> Dict[str, Any]:
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"Audio file not found: {file_path}")

        # 1. Load audio (always 16 kHz mono)
        audio, sr = self._load_audio(file_path)
        duration = len(audio) / sr

        # 2. Whisper — full transcription + word-level timestamps
        transcription_data = self._transcribe_with_words(file_path)
        transcription_text = transcription_data["text"]
        words = transcription_data["words"]          # [{word, start, end, is_hesitation}, …]
        stop_times = transcription_data["stop_times"]  # [{start, end, duration}, …]

        # 3. Acoustic feature extraction
        features = self._extract_features(audio, sr, transcription_text, words, stop_times)

        # 4. Emotion analysis (acoustic + lexical)
        emotion = self._analyze_emotion(audio, sr, transcription_text)

        # 5. Quality scores
        scores = self._compute_scores(features, emotion)

        # 6. Recommendations
        recommendations = self._generate_recommendations(features, emotion, scores)

        # 7. DSP config
        dsp_config = self._generate_dsp_config(features, scores)

        return {
            "duration_seconds": round(duration, 2),
            "sample_rate": sr,
            "transcription": transcription_text,
            "words": words,
            "stop_times": stop_times,
            "emotion": emotion,
            "features": features,
            "scores": scores,
            "recommendations": recommendations,
            "dsp_config": dsp_config,
        }

    # =========================================================================
    # AUDIO LOADING
    # =========================================================================

    def _load_audio(self, path: str) -> Tuple[np.ndarray, int]:
        try:
            audio, sr = librosa.load(path, sr=16000, mono=True)
            return audio, int(sr)
        except Exception:
            import scipy.signal as sig
            audio, sr = sf.read(path)
            if audio.ndim > 1:
                audio = audio.mean(axis=1)
            if sr != 16000:
                n = int(len(audio) * 16000 / sr)
                audio = sig.resample(audio, n).astype(np.float32)
                sr = 16000
            return audio.astype(np.float32), int(sr)

    # =========================================================================
    # WHISPER — WORD-LEVEL TIMESTAMPS + STOP DETECTION
    # =========================================================================

    def _transcribe_with_words(self, path: str) -> Dict[str, Any]:
        """
        Returns:
            text        : full transcription string
            words       : list of {word, start, end, is_hesitation, duration}
            stop_times  : list of {start, end, duration} for inter-word pauses > 0.3 s

        Key insight: whisper.transcribe() accepts EITHER a file path OR a
        numpy float32 array at 16 kHz.  Passing the array directly bypasses
        ALL file I/O and FFmpeg — the definitive fix for Windows environments
        where FFmpeg is not installed.
        """
        import os as _os

        # ── Verify source file exists ────────────────────────────────────────
        path = str(_os.path.abspath(path))
        if not _os.path.isfile(path):
            print(f"[Whisper] ERROR — file not found: {path}")
            return {"text": "", "words": [], "stop_times": []}

        # ── Load audio with librosa (handles MP3/M4A/OGG without FFmpeg) ─────
        print(f"[Whisper] loading audio: {path}")
        try:
            audio_array = librosa.load(path, sr=16000, mono=True)[0]  # float32, 16 kHz
        except Exception as e:
            print(f"[Whisper] librosa load failed: {e}")
            return {"text": "", "words": [], "stop_times": []}

        print(f"[Whisper] audio loaded — {len(audio_array)/16000:.1f}s, passing array to Whisper")
        result = None

        # ── Attempt 1: word-level timestamps (array input, no FFmpeg) ────────
        try:
            result = self.whisper_model.transcribe(
                audio_array,          # ← numpy array, not a file path
                word_timestamps=True,
                language=None,
                verbose=False,
                fp16=False,
            )
            if not result.get("text", "").strip():
                print("[Whisper] word_timestamps returned empty — retrying plain")
                result = None
        except Exception as e:
            print(f"[Whisper] word_timestamps attempt failed: {e}")
            result = None

        # ── Attempt 2: plain transcription (array input, no FFmpeg) ──────────
        if result is None:
            try:
                result = self.whisper_model.transcribe(
                    audio_array,      # ← numpy array, not a file path
                    word_timestamps=False,
                    language=None,
                    verbose=False,
                    fp16=False,
                )
            except Exception as e:
                print(f"[Whisper] plain transcription also failed: {e}")
                return {"text": "", "words": [], "stop_times": []}

        if not result or not result.get("text", "").strip():
            print("[Whisper] both attempts returned empty text — audio may be silent or non-speech")
            return {"text": "", "words": [], "stop_times": []}

        full_text = result.get("text", "").strip()
        language = result.get("language", "unknown")
        print(f"[Whisper] language={language}  chars={len(full_text)}")

        # Flatten all word segments
        raw_words: List[Dict] = []
        for seg in result.get("segments", []):
            for w in seg.get("words", []):
                token = w.get("word", "").strip()
                if not token:
                    continue
                raw_words.append({
                    "word": token,
                    "start": round(w.get("start", 0.0), 3),
                    "end": round(w.get("end", 0.0), 3),
                })

        # Annotate hesitations
        words = []
        for w in raw_words:
            clean = w["word"].lower().strip(",.!?;:\"'")
            is_hes = clean in HESITATION_WORDS
            words.append({
                "word": w["word"],
                "start": w["start"],
                "end": w["end"],
                "duration": round(w["end"] - w["start"], 3),
                "is_hesitation": is_hes,
            })

        # Detect stop/pause times between words (gap > 0.3 s = meaningful pause)
        PAUSE_THRESHOLD = 0.30   # seconds
        stop_times = []
        for i in range(1, len(words)):
            gap_start = words[i - 1]["end"]
            gap_end = words[i]["start"]
            gap = gap_end - gap_start
            if gap >= PAUSE_THRESHOLD:
                stop_times.append({
                    "start": round(gap_start, 3),
                    "end": round(gap_end, 3),
                    "duration": round(gap, 3),
                })

        return {"text": full_text, "words": words, "stop_times": stop_times}

    # =========================================================================
    # ACOUSTIC FEATURE EXTRACTION
    # =========================================================================

    def _extract_features(
        self,
        audio: np.ndarray,
        sr: int,
        text: str,
        words: List[Dict],
        stop_times: List[Dict],
    ) -> Dict[str, float]:

        duration = len(audio) / sr

        # ── Speech metrics (word-level) ──────────────────────────────────────
        word_count = len([w for w in words if not w["is_hesitation"]])
        total_words = len(words)
        speech_rate = (word_count / duration) * 60 if duration > 0 else 0.0
        hesitation_count = sum(1 for w in words if w["is_hesitation"])
        pause_count = len(stop_times)
        avg_pause_duration = (
            float(np.mean([s["duration"] for s in stop_times])) if stop_times else 0.0
        )

        # ── Pitch (pyin — most accurate) ─────────────────────────────────────
        f0, voiced_flag, _ = librosa.pyin(
            audio,
            fmin=librosa.note_to_hz("C2"),
            fmax=librosa.note_to_hz("C7"),
        )
        voiced_f0 = f0[voiced_flag] if voiced_flag is not None else np.array([])
        pitch_mean = float(np.nanmean(voiced_f0)) if len(voiced_f0) > 0 else 0.0
        pitch_std = float(np.nanstd(voiced_f0)) if len(voiced_f0) > 0 else 0.0
        # Coefficient of variation (std/mean) typically 0.05–0.5 for speech
        cv = pitch_std / max(pitch_mean, 1.0)
        pitch_stability = max(0.0, min(100.0, 100.0 - (cv / 0.4) * 100.0))

        # ── Volume / energy ───────────────────────────────────────────────────
        rms = librosa.feature.rms(y=audio)[0]
        avg_rms = float(np.mean(rms))
        average_volume_db = float(20.0 * np.log10(avg_rms + 1e-9))
        dynamic_range_db = float(
            20.0 * np.log10(np.max(rms) + 1e-9)
            - 20.0 * np.log10(np.min(rms) + 1e-9)
        )

        # ── Spectral clarity ──────────────────────────────────────────────────
        spectral_centroid = librosa.feature.spectral_centroid(y=audio, sr=sr)[0]
        spec_mean = float(np.mean(spectral_centroid))
        # Speech centroid typically 1000–3000 Hz; map that range to ~40–95
        spectral_clarity = min(100.0, max(0.0, 20.0 + (spec_mean / 3500.0) * 80.0))

        # ── Sibilance (6–10 kHz) ──────────────────────────────────────────────
        stft = np.abs(librosa.stft(audio))
        freqs = librosa.fft_frequencies(sr=sr)
        sibilance_mask = (freqs >= 6000) & (freqs <= 10000)
        total_energy = np.sum(stft ** 2) + 1e-9
        sibilance_level = float(
            (np.sum(stft[sibilance_mask] ** 2) / total_energy) * 100.0
        )

        # ── Accent (MFCC variance, normalised to 0–100) ───────────────────────
        mfccs = librosa.feature.mfcc(y=audio, sr=sr, n_mfcc=13)
        mfcc_var = float(np.mean(np.var(mfccs, axis=1)))
        # MFCC variance typically ranges ~50–5000; use log scale for 0–100
        accent_score = min(100.0, max(0.0, (np.log1p(mfcc_var) / np.log1p(5000)) * 100.0))

        # ── Speech regularity (ZCR stability) ─────────────────────────────────
        zcr = librosa.feature.zero_crossing_rate(audio)[0]
        zcr_std = float(np.std(zcr))
        # ZCR std typically 0.01–0.15; scale to 0–100 (lower std = more regular)
        speech_regularity = max(0.0, min(100.0, 100.0 - (zcr_std / 0.12) * 100.0))

        return {
            "audio_duration": round(duration, 2),
            "word_count": word_count,
            "total_word_count": total_words,
            "speech_rate": round(speech_rate, 2),
            "pause_count": pause_count,
            "avg_pause_duration": round(avg_pause_duration, 3),
            "hesitation_count": hesitation_count,
            "pitch_mean": round(pitch_mean, 2),
            "pitch_stability": round(pitch_stability, 2),
            "pitch_variation": round(pitch_std, 2),
            "spectral_clarity": round(spectral_clarity, 2),
            "sibilance_level": round(sibilance_level, 2),
            "average_volume": round(average_volume_db, 2),
            "energy_level": round(avg_rms, 4),
            "dynamic_range": round(dynamic_range_db, 2),
            "accent_score": round(accent_score, 2),
            "speech_regularity": round(speech_regularity, 2),
        }

    # =========================================================================
    # EMOTION ANALYSIS — acoustic + lexical
    # =========================================================================

    # Simple lexical cues (extend as needed)
    _HAPPY_WORDS = {
        "great", "love", "happy", "excellent", "wonderful", "amazing", "fantastic",
        "good", "joy", "delighted", "excited", "thrilled",
        "super", "génial", "formidable", "content", "heureux",
    }
    _SAD_WORDS = {
        "sad", "sorry", "unfortunately", "problem", "bad", "terrible", "awful",
        "disappointed", "regret", "triste", "dommage", "désolé",
    }
    _ANGRY_WORDS = {
        "angry", "furious", "unacceptable", "frustrated", "ridiculous", "absurd",
        "not acceptable", "colère", "inacceptable", "énervé",
    }

    def _analyze_emotion(
        self, audio: np.ndarray, sr: int, text: str
    ) -> Dict[str, Any]:

        # Acoustic features
        rms = librosa.feature.rms(y=audio)[0]
        avg_energy = float(np.mean(rms))
        max_energy = float(np.max(rms))

        f0, voiced_flag, _ = librosa.pyin(
            audio,
            fmin=librosa.note_to_hz("C2"),
            fmax=librosa.note_to_hz("C7"),
        )
        voiced_f0 = f0[voiced_flag] if voiced_flag is not None else np.array([])
        pitch_mean = float(np.nanmean(voiced_f0)) if len(voiced_f0) > 0 else 0.0
        pitch_std = float(np.nanstd(voiced_f0)) if len(voiced_f0) > 0 else 0.0

        # Lexical cues
        words_lower = set(text.lower().split())
        happy_hits = len(words_lower & self._HAPPY_WORDS)
        sad_hits = len(words_lower & self._SAD_WORDS)
        angry_hits = len(words_lower & self._ANGRY_WORDS)

        # ── Scoring per emotion ───────────────────────────────────────────────
        scores: Dict[str, float] = {
            "happy": 0.0,
            "sad": 0.0,
            "angry": 0.0,
            "calm": 0.0,
            "energetic": 0.0,
            "neutral": 0.0,
        }

        # Happy: moderate-high energy, rising pitch variation, happy words
        scores["happy"] = (
            (0.4 if avg_energy > 0.025 else 0.1)
            + (0.3 if pitch_std > 40 else 0.05)
            + min(0.3, happy_hits * 0.1)
        )

        # Sad: low energy, low pitch, sad words
        scores["sad"] = (
            (0.4 if avg_energy < 0.015 else 0.05)
            + (0.3 if pitch_mean < 150 else 0.05)
            + min(0.3, sad_hits * 0.1)
        )

        # Angry: high energy spikes, high pitch std, angry words
        scores["angry"] = (
            (0.4 if max_energy > 0.08 else 0.05)
            + (0.3 if pitch_std > 60 else 0.05)
            + min(0.3, angry_hits * 0.1)
        )

        # Energetic: high sustained energy, high pitch variation
        scores["energetic"] = (
            (0.5 if avg_energy > 0.035 else 0.1)
            + (0.5 if pitch_std > 50 else 0.1)
        ) * 0.7

        # Calm: low energy, low pitch variation
        scores["calm"] = (
            (0.5 if avg_energy < 0.02 else 0.1)
            + (0.5 if pitch_std < 25 else 0.1)
        ) * 0.7

        # Neutral: fallback
        scores["neutral"] = 0.3

        # Normalise
        total = sum(scores.values()) or 1.0
        probs = {k: round(v / total, 3) for k, v in scores.items()}

        dominant = max(probs, key=probs.__getitem__)
        confidence = probs[dominant]

        # Friendly label
        label_map = {
            "happy": "Happy",
            "sad": "Sad",
            "angry": "Angry",
            "calm": "Calm / Relaxed",
            "energetic": "Energetic / Enthusiastic",
            "neutral": "Neutral / Professional",
        }

        return {
            "emotion": label_map[dominant],
            "emotion_key": dominant,
            "confidence": round(confidence, 2),
            "all_emotions": probs,
        }

    # =========================================================================
    # SCORING
    # =========================================================================

    def _compute_scores(self, f: Dict, emotion: Dict) -> Dict[str, float]:
        # ── Clarity (composite: spectral + hesitations + volume + stability) ─
        spectral_component = f["spectral_clarity"]
        hesitation_penalty = f["hesitation_count"] * 5
        volume_component = max(0.0, min(100.0, (f["average_volume"] + 40) * 2.5))
        stability_component = f["pitch_stability"]
        clarity = (
            spectral_component * 0.35
            + volume_component * 0.20
            + stability_component * 0.20
            + max(0.0, 100.0 - hesitation_penalty) * 0.25
        )
        if f["energy_level"] < 0.01:
            clarity *= 0.6
        clarity = max(0.0, min(100.0, clarity))

        # ── Pace (ideal 120–150 wpm) ──────────────────────────────────────────
        sr = f["speech_rate"]
        if 120 <= sr <= 150:
            pace = 100.0
        elif 100 <= sr < 120 or 150 < sr <= 170:
            pace = 80.0
        elif sr < 100:
            pace = max(0.0, 60.0 - (100 - sr) / 2)
        else:
            pace = max(0.0, 60.0 - (sr - 170) / 2)

        # ── Expressiveness ────────────────────────────────────────────────────
        pv = f["pitch_variation"]
        emotion_score = 90.0 if pv > 40 else (75.0 if pv > 25 else 60.0)
        # Boost if detected emotion is non-neutral
        if emotion.get("emotion_key") in ("happy", "energetic"):
            emotion_score = min(100.0, emotion_score + 5)

        # ── Neutrality (call-center metric: calm, steady, professional tone) ─
        # Emotion component: neutral/calm emotions score highest
        emo_key = emotion.get("emotion_key", "neutral")
        emo_neutrality = {"neutral": 95, "calm": 90, "happy": 60, "energetic": 40, "sad": 35, "angry": 15}.get(emo_key, 50)
        # Pitch steadiness: low variation = more neutral delivery
        pitch_neutrality = max(0.0, min(100.0, 100.0 - min(pv, 60) / 60.0 * 70.0))
        neutrality = (
            emo_neutrality * 0.30
            + pitch_neutrality * 0.25
            + f["speech_regularity"] * 0.25
            + max(0.0, 100.0 - f["accent_score"]) * 0.20
        )

        # ── Fatigue ───────────────────────────────────────────────────────────
        fatigue = max(
            0.0,
            min(
                100.0,
                (100.0 - f["pitch_stability"]) * 0.5
                + max(0.0, 30.0 - f["dynamic_range"]) * 1.5,
            ),
        )

        # ── Overall ──────────────────────────────────────────────────────────
        overall = clarity * 0.40 + pace * 0.35 + emotion_score * 0.25

        # ── Call-center score ─────────────────────────────────────────────────
        call_center = (
            clarity * 0.30
            + neutrality * 0.25
            + f["pitch_stability"] * 0.20
            + f["speech_regularity"] * 0.15
            + max(0.0, 100.0 - fatigue) * 0.10
        )

        def clamp(v: float) -> float:
            return round(min(100.0, max(0.0, v)), 1)

        return {
            "overall_score": clamp(overall),
            "clarity_score": clamp(clarity),
            "pace_score": clamp(pace),
            "emotion_score": clamp(emotion_score),
            "fatigue_score": clamp(fatigue),
            "neutrality_score": clamp(neutrality),
            "call_center_score": clamp(call_center),
        }

    # =========================================================================
    # RECOMMENDATIONS
    # =========================================================================

    def _generate_recommendations(
        self, f: Dict, emotion: Dict, s: Dict
    ) -> List[Dict]:
        recs = []

        # ── Hesitations ──────────────────────────────────────────────────────
        if f["hesitation_count"] > 3:
            recs.append({
                "type": "clarity", "severity": "high",
                "title": "Too Many Filler Words",
                "description": (
                    f"{f['hesitation_count']} filler words detected "
                    f"('uh', 'um', 'hmm' …). Use intentional silent pauses instead."
                ),
                "action": "Practice pause-based delivery",
            })
        elif f["hesitation_count"] > 1:
            recs.append({
                "type": "clarity", "severity": "medium",
                "title": "Some Filler Words",
                "description": f"{f['hesitation_count']} filler words. Aim for zero.",
                "action": "Record yourself and listen back",
            })

        # ── Speech pace ──────────────────────────────────────────────────────
        if f["speech_rate"] < 100:
            recs.append({
                "type": "pace", "severity": "medium",
                "title": "Speaking Too Slowly",
                "description": f"Rate: {f['speech_rate']:.0f} wpm. Target 120–150 wpm.",
                "action": "Increase speaking pace",
            })
        elif f["speech_rate"] > 170:
            recs.append({
                "type": "pace", "severity": "high",
                "title": "Speaking Too Fast",
                "description": f"Rate: {f['speech_rate']:.0f} wpm. Slow down for clarity.",
                "action": "Reduce speaking pace",
            })

        # ── Monotone ─────────────────────────────────────────────────────────
        if f["pitch_variation"] < 25:
            recs.append({
                "type": "eq", "severity": "medium",
                "title": "Monotone Delivery",
                "description": "Low pitch variation — vary intonation for engagement.",
                "action": "Boost mid EQ + increase dynamic expression",
            })

        # ── Strategic pauses ─────────────────────────────────────────────────
        if f["pause_count"] < 2 and f["audio_duration"] > 10:
            recs.append({
                "type": "clarity", "severity": "low",
                "title": "Add Strategic Pauses",
                "description": "Very few pauses. Use pauses to structure speech and aid comprehension.",
                "action": "Insert deliberate pauses between key points",
            })

        # ── Sibilance ────────────────────────────────────────────────────────
        if f["sibilance_level"] > 8:
            recs.append({
                "type": "deesser", "severity": "high",
                "title": "High Sibilance (Harsh S/Sh Sounds)",
                "description": "Heavy 's/sh' harshness detected. Enable de-esser + EQ high cut.",
                "action": "Enable De-esser + EQ High Cut @ 8 kHz",
            })
        elif f["sibilance_level"] > 4:
            recs.append({
                "type": "deesser", "severity": "medium",
                "title": "Moderate Sibilance",
                "description": "Enable de-esser at –6 dB threshold around 7 kHz.",
                "action": "Enable De-esser",
            })

        # ── Accent ───────────────────────────────────────────────────────────
        if f["accent_score"] > 60:
            recs.append({
                "type": "preset", "severity": "high",
                "title": "Strong Accent Detected",
                "description": "Apply 'Clear' EQ preset to improve intelligibility.",
                "action": "Apply Clear Preset",
            })
        elif f["accent_score"] > 35:
            recs.append({
                "type": "preset", "severity": "medium",
                "title": "Moderate Accent",
                "description": "Slight accent. Light EQ mid boost can improve clarity.",
                "action": "Apply Mid EQ Boost",
            })

        # ── Pitch stability ──────────────────────────────────────────────────
        if f["pitch_stability"] < 50:
            recs.append({
                "type": "compressor", "severity": "high",
                "title": "Unstable Voice",
                "description": "High pitch instability. Apply compression (ratio 4:1).",
                "action": "Increase Compression Ratio",
            })

        # ── Pitch too high ───────────────────────────────────────────────────
        if f["pitch_mean"] > 250:
            shift = round((f["pitch_mean"] - 200) / 20, 1)
            recs.append({
                "type": "pitch", "severity": "medium",
                "title": "Pitch Too High",
                "description": f"Fundamental: {f['pitch_mean']:.0f} Hz. Suggest –{shift} semitone shift.",
                "action": f"Shift Pitch –{shift} Semitones",
            })

        # ── Volume ───────────────────────────────────────────────────────────
        if f["average_volume"] < -30:
            recs.append({
                "type": "gain", "severity": "medium",
                "title": "Low Volume",
                "description": f"Average {f['average_volume']:.1f} dBFS. Increase output gain.",
                "action": "Increase Output Gain +6 dB",
            })
        elif f["average_volume"] > -6:
            recs.append({
                "type": "gain", "severity": "medium",
                "title": "Volume Too Loud / Risk of Clipping",
                "description": f"Average {f['average_volume']:.1f} dBFS — reduce gain to avoid distortion.",
                "action": "Reduce Gain –4 dB",
            })

        # ── Emotion-specific advice ───────────────────────────────────────────
        emo_key = emotion.get("emotion_key", "neutral")
        if emo_key == "angry":
            recs.append({
                "type": "delivery", "severity": "high",
                "title": "Angry Tone Detected",
                "description": "Voice sounds tense/aggressive — take a breath, lower energy, slow down.",
                "action": "Practice calm, measured delivery",
            })
        elif emo_key == "sad":
            recs.append({
                "type": "delivery", "severity": "medium",
                "title": "Low Energy / Sad Tone",
                "description": "Voice sounds flat or disengaged. Add energy and vary your intonation.",
                "action": "Smile while speaking; stand up for better projection",
            })
        elif emo_key == "happy":
            recs.append({
                "type": "delivery", "severity": "low",
                "title": "Positive & Engaging Tone ✓",
                "description": "Great warmth detected — maintain this energy throughout the call.",
                "action": "Keep it up!",
            })

        # ── Overall quality ──────────────────────────────────────────────────
        if s["overall_score"] >= 85:
            recs.append({
                "type": "none", "severity": "low",
                "title": "Excellent Performance! 🎉",
                "description": "Voice is call-center ready with high clarity and pace.",
                "action": "Keep it up",
            })
        elif s["overall_score"] >= 70:
            recs.append({
                "type": "none", "severity": "low",
                "title": "Good Performance",
                "description": "A few tweaks will make you excellent.",
                "action": "Fine-tune settings",
            })

        if not recs:
            recs.append({
                "type": "none", "severity": "low",
                "title": "Voice Quality Excellent",
                "description": "No significant issues detected.",
                "action": "No Action Required",
            })

        return recs

    # =========================================================================
    # DSP CONFIG
    # =========================================================================

    def _generate_dsp_config(self, f: Dict, s: Dict) -> Dict[str, Any]:
        eq_enabled = (
            f["spectral_clarity"] < 60
            or f["sibilance_level"] > 4
            or f["accent_score"] > 30
        )
        eq_low_gain = 2.0 if f["average_volume"] < -25 else 0.0
        eq_mid_gain = (
            3.0 if f["accent_score"] > 60
            else (1.5 if f["spectral_clarity"] < 50 else 0.0)
        )
        eq_high_gain = (
            -4.0 if f["sibilance_level"] > 8
            else (-2.0 if f["sibilance_level"] > 4 else 0.0)
        )

        comp_enabled = f["dynamic_range"] > 20 or f["pitch_stability"] < 70
        comp_threshold = -18.0 if f["pitch_stability"] < 50 else -24.0
        comp_ratio = 4.0 if f["pitch_stability"] < 50 else 2.5

        deesser_enabled = f["sibilance_level"] > 4
        deesser_threshold = -18.0 if f["sibilance_level"] > 8 else -12.0

        # Target –18 dBFS average
        output_gain = max(-6.0, min(12.0, -18.0 - f["average_volume"]))

        return {
            "eq_enabled": eq_enabled,
            "eq_low_gain": round(eq_low_gain, 1),
            "eq_mid_gain": round(eq_mid_gain, 1),
            "eq_high_gain": round(eq_high_gain, 1),
            "comp_enabled": comp_enabled,
            "comp_threshold": round(comp_threshold, 1),
            "comp_ratio": round(comp_ratio, 1),
            "comp_attack_ms": 5.0,
            "comp_release_ms": 80.0,
            "deesser_enabled": deesser_enabled,
            "deesser_threshold": round(deesser_threshold, 1),
            "deesser_frequency_hz": 7000.0,
            "limiter_enabled": True,
            "limiter_threshold": -1.0,
            "limiter_release_ms": 50.0,
            "output_gain": round(output_gain, 1),
        }
