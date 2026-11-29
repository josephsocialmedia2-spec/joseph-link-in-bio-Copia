#!/usr/bin/env python3
"""Genera MP3 unico Google Cloud TTS, voce femminile italiana it-IT-Neural2-A.
Prerequisiti: Python 3, ffmpeg, pip install google-cloud-texttospeech.
Abilitare Cloud Text-to-Speech e configurare Application Default Credentials
(gcloud auth application-default login o credenziali autorizzate).
Non salvare chiavi nel repository. La generazione può comportare costi Google Cloud.
Eseguire: python genera_google_mp3.py
Poi pubblicare audio/google-continuo-*.mp3 e audio/google-manifest.json insieme.
"""
import hashlib
import io
import json
import re
import subprocess
import tempfile
import wave
from pathlib import Path
from google.cloud import texttospeech

BASE = Path(__file__).resolve().parent
VOICE = "it-IT-Neural2-A"
RATE = 24000

def chunks(text, limit=4000):
    current = ""
    for word in text.split():
        trial = (current + " " + word).strip()
        if len(trial.encode("utf-8")) > limit:
            if current:
                yield current
            if len(word.encode("utf-8")) > limit:
                raise ValueError("Parola oltre il limite di richiesta")
            current = word
        else:
            current = trial
    if current:
        yield current

def main():
    html = (BASE / "index.html").read_text(encoding="utf-8")
    match = re.search(r"const L=(\[.*?\]);\s*const \$=", html, re.S)
    if not match:
        raise RuntimeError("Elenco lezioni non trovato")
    lessons = json.loads(match.group(1))
    if not lessons:
        raise RuntimeError("Nessuna lezione")
    version = "google-ocme-" + hashlib.sha256((VOICE + match.group(1)).encode()).hexdigest()[:12]
    name = "google-continuo-" + version.removeprefix("google-ocme-") + ".mp3"
    out = BASE / "audio"
    out.mkdir(exist_ok=True)
    client = texttospeech.TextToSpeechClient()
    voice = texttospeech.VoiceSelectionParams(language_code="it-IT", name=VOICE)
    config = texttospeech.AudioConfig(audio_encoding=texttospeech.AudioEncoding.LINEAR16, sample_rate_hertz=RATE)
    chapters, frames = [], 0
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        wav_path = tmp / "continuo.wav"
        with wave.open(str(wav_path), "wb") as target:
            target.setnchannels(1)
            target.setsampwidth(2)
            target.setframerate(RATE)
            for lesson in lessons:
                chapters.append({"id": lesson["id"], "title": lesson["title"], "start": round(frames / RATE, 6)})
                print("Google TTS:", lesson["title"], flush=True)
                for part in chunks(lesson["title"] + ". " + lesson["text"]):
                    response = client.synthesize_speech(input=texttospeech.SynthesisInput(text=part), voice=voice, audio_config=config)
                    with wave.open(io.BytesIO(response.audio_content), "rb") as source:
                        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, RATE):
                            raise RuntimeError("Formato audio inatteso")
                        count = source.getnframes()
                        target.writeframes(source.readframes(count))
                        frames += count
                silence = int(RATE * 0.6)
                target.writeframes(b"\x00\x00" * silence)
                frames += silence
        mp3 = tmp / name
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "96k", str(mp3)], check=True)
        if mp3.stat().st_size == 0:
            raise RuntimeError("MP3 vuoto")
        (out / name).write_bytes(mp3.read_bytes())
        manifest = {"version": version, "provider": "google-cloud-tts", "voice": VOICE, "file": name, "duration": round(frames / RATE, 6), "chapters": chapters}
        (out / "google-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Generati", out / name, "e", out / "google-manifest.json")

if __name__ == "__main__":
    main()
