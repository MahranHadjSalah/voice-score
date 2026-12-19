import json
import sys

from faster_whisper import WhisperModel

HESITATION_WORDS = {
    "uh", "um", "er", "ah",
    "hmm", "hm", "mmm",
    "euh", "hum", "bah", "ben",
    "eee", "aaa",
}


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "audio path missing"}))
        raise SystemExit(1)

    audio_path = sys.argv[1]
    model_size = sys.argv[2] if len(sys.argv) > 2 else "tiny"

    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        audio_path,
        beam_size=1,
        best_of=1,
        temperature=0.0,
        vad_filter=True,
        word_timestamps=True,
    )

    transcript_parts = []
    words = []
    stop_times = []
    last_end = None

    for segment in segments:
        if segment.text:
            transcript_parts.append(segment.text.strip())
        for word in getattr(segment, "words", []) or []:
            token = (word.word or "").strip()
            if not token:
                continue
            start = round(float(word.start or 0.0), 3)
            end = round(float(word.end or 0.0), 3)
            clean = token.lower().strip(",.!?;:\"'")
            if last_end is not None and start - last_end >= 0.35:
                stop_times.append(
                    {
                        "start": round(last_end, 3),
                        "end": start,
                        "duration": round(start - last_end, 3),
                    }
                )
            words.append(
                {
                    "word": token,
                    "start": start,
                    "end": end,
                    "duration": round(end - start, 3),
                    "is_hesitation": clean in HESITATION_WORDS,
                }
            )
            last_end = end

    print(
        json.dumps(
            {
                "transcription": " ".join(part for part in transcript_parts if part).strip(),
                "language": getattr(info, "language", None),
                "words": words,
                "stop_times": stop_times,
            }
        )
    )


if __name__ == "__main__":
    main()
