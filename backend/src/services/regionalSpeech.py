import base64
import json
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

model_dir = Path(__file__).resolve().parents[2] / ".cache" / "regional" / "model"


def load_model():
    return WhisperModel(
        str(model_dir), device="cpu", compute_type="int8",
        cpu_threads=3, local_files_only=True,
    )


def transcribe(model, pcm):
    audio = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    segments, _ = model.transcribe(
        audio, language="bn", task="transcribe", temperature=0,
        beam_size=1, condition_on_previous_text=False, without_timestamps=True,
        no_repeat_ngram_size=6,
    )
    return " ".join(segment.text.strip() for segment in segments).strip()


if __name__ == "__main__":
    model = load_model()
    for line in sys.stdin.buffer:
        try:
            transcript = transcribe(model, base64.b64decode(line))
            result = {"transcript": transcript}
        except Exception as error:
            print(type(error).__name__, file=sys.stderr)
            result = {"error": "Transcription failed"}
        print(json.dumps(result), flush=True)
