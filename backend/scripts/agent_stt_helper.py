import json
import sys

from faster_whisper import WhisperModel


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "audio path missing"}))
        raise SystemExit(1)

    audio_path = sys.argv[1]
    model_size = sys.argv[2] if len(sys.argv) > 2 else "tiny"
    language = sys.argv[3] if len(sys.argv) > 3 else "en"

    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        audio_path,
        language=language,
        beam_size=1,
        best_of=1,
        temperature=0.0,
    )

    transcript = " ".join(segment.text.strip() for segment in segments if segment.text).strip()
    print(
        json.dumps(
            {
                "transcription": transcript,
                "language": getattr(info, "language", language),
            }
        )
    )


if __name__ == "__main__":
    main()
