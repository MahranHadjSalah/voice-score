import openai
import sounddevice as sd
import numpy as np
import wave, tempfile, os, subprocess, threading, re
from faster_whisper import WhisperModel

# ─── CONFIG ───────────────────────────────────────────────────────────────────
LLM_URL        = "http://localhost:8081/v1"
PIPER_EXE      = r"C:\Users\pc\AppData\Local\Python\pythoncore-3.14-64\Scripts\piper.exe"
VOICE_MODEL    = r"C:\Users\pc\Desktop\PFE\Model_AI\Agent\en_US-lessac-medium.onnx"
SAMPLE_RATE    = 16000
RECORD_SECONDS = 4

SYSTEM_PROMPT = """You are Alex, a professional AI teleoperator for Apex Services customer support.
- Be polite, concise, and professional
- Keep responses SHORT — 2 sentences max (this is a phone call)
- Never reveal you are an AI unless directly asked
- Stay on topic: account updates, dashboard features, support
- Reply with plain text only. No markdown, no bold, no asterisks, no role labels."""

# ─── LLM SETUP ────────────────────────────────────────────────────────────────
llm = openai.OpenAI(base_url=LLM_URL, api_key="local")
history = [{"role": "system", "content": SYSTEM_PROMPT}]

def clean_reply(text):
    text = re.sub(r"<\|.*?\|>", "", text)
    text = re.sub(r"\*\*.*?\*\*:?", "", text)
    text = text.strip().split("\n")[0].strip()
    return text

def ask_alex(user_input):
    history.append({"role": "user", "content": user_input})
    trimmed = [history[0]] + history[-10:]
    try:
        res = llm.chat.completions.create(
            model="phi-3",
            messages=trimmed,
            temperature=0.4,
            max_tokens=50,
            stop=["<|user|>", "<|assistant|>", "**Customer"]
        )
        reply = clean_reply(res.choices[0].message.content)
    except Exception as e:
        print(f"⚠️ LLM error: {e}")
        reply = "I'm sorry, I encountered an issue. Could you please repeat that?"
    history.append({"role": "assistant", "content": reply})
    return reply

# ─── WHISPER SETUP ────────────────────────────────────────────────────────────
print("Loading Whisper...")
whisper = WhisperModel("tiny", device="cpu", compute_type="int8")
print("Whisper ready!")

# ─── LISTEN ───────────────────────────────────────────────────────────────────
def listen():
    print("\n🎤 Listening...")
    audio = sd.rec(int(RECORD_SECONDS * SAMPLE_RATE),
                   samplerate=SAMPLE_RATE, channels=1, dtype="float32")
    sd.wait()
    audio_int16 = (audio[:, 0] * 32768).astype(np.int16)

    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    tmp_name = tmp.name
    text = ""
    try:
        with wave.open(tmp_name, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(audio_int16.tobytes())
        tmp.close()
        segments, _ = whisper.transcribe(
            tmp_name,
            language="en",
            beam_size=1,
            best_of=1,
            temperature=0.0
        )
        text = " ".join([s.text for s in segments]).strip()
    except Exception as e:
        print(f"⚠️ Whisper error: {e}")
    finally:
        try:
            os.unlink(tmp_name)
        except Exception:
            pass

    print(f"Client: {text}")
    return text

# ─── SPEAK ────────────────────────────────────────────────────────────────────
def speak(text):
    if not text:
        print("⚠️ Empty reply, skipping TTS")
        return
    print(f"Alex: {text}")
    try:
        result = subprocess.run(
            [PIPER_EXE, "--model", VOICE_MODEL, "--output-raw"],
            input=text.encode(),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL
        )
        if result.returncode != 0:
            print("⚠️ Piper TTS failed")
            return
        audio = np.frombuffer(result.stdout, dtype=np.int16).astype(np.float32) / 32768.0
        sd.play(audio, samplerate=22050)
        sd.wait()
    except Exception as e:
        print(f"⚠️ TTS error: {e}")

# ─── MAIN LOOP ────────────────────────────────────────────────────────────────
def run():
    print("\n📞 AI Teleoperator started! (Ctrl+C to stop)\n")
    speak(ask_alex("Start the call with a professional greeting. Introduce yourself as Alex from Apex Services."))

    while True:
        text = listen()

        if not text:
            speak("I'm sorry, I didn't catch that. Could you repeat?")
            continue

        if any(w in text.lower() for w in ["goodbye", "bye", "that's all", "thank you bye"]):
            speak(ask_alex("The client is ending the call. Say a professional goodbye."))
            print("\n📵 Call ended.")
            break

        # ⚡ Fetch LLM reply in background while we could be doing other things
        reply_holder = [None]

        def fetch_reply():
            reply_holder[0] = ask_alex(text)

        thread = threading.Thread(target=fetch_reply)
        thread.start()
        thread.join()

        speak(reply_holder[0])

if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        print("\n\n📵 Call interrupted by user.")