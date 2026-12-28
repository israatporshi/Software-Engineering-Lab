import hashlib
import shutil
import subprocess
import sys
import urllib.request
import venv
from pathlib import Path

root = Path(__file__).resolve().parents[1] / ".cache" / "regional"
folder = root / "model"
revision = "0863fbe989cae9c9ace50beb33b980794528ae9d"
repo = "IamSanjid/tugstugi_bengaliai-regional-asr_whisper-medium-ct2"
files = {
    "model.bin": "d26988b2eedcac344624e59599144cf50c913b7f28de546981d38595595c776d",
    "config.json": "66405922f47151019e6444d77c63baf22f51c6f87f8ade31f6bd265676d7c4fc",
    "preprocessor_config.json": "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
    "tokenizer.json": "54accbae1f0b1f80cbd0added8742cbb702f4f52e718176e463ecec6b754b102",
    "vocabulary.json": "c69af9b09d38409b51f7388a6b7938f4397d2208587497a9032b71690bd570e7",
}


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def download(name, expected):
    target = folder / name
    if target.exists() and digest(target) == expected:
        return
    print("Downloading", name, flush=True)
    temp = folder / (name + ".part")
    offset = temp.stat().st_size if temp.exists() else 0
    url = f"https://huggingface.co/{repo}/resolve/{revision}/{name}"
    headers = {"Range": f"bytes={offset}-"} if offset else {}
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=120) as response:
        mode = "ab" if response.status == 206 else "wb"
        with temp.open(mode) as output:
            shutil.copyfileobj(response, output)
    if digest(temp) != expected:
        temp.unlink()
        raise RuntimeError(f"Incomplete or invalid download for {name}. Run setup again.")
    temp.replace(target)


if __name__ == "__main__":
    if sys.version_info < (3, 11):
        sys.exit("Use Python 3.11 or newer.")
    folder.mkdir(parents=True, exist_ok=True)
    env = root / "venv"
    python = env / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not python.exists():
        venv.create(env, with_pip=True)
    subprocess.run([
        str(python), "-m", "pip", "install", "--only-binary=:all:",
        "faster-whisper==1.2.1", "ctranslate2==4.9.5",
    ], check=True)
    subprocess.run([str(python), "-c", "import faster_whisper"], check=True)
    for filename, checksum in files.items():
        download(filename, checksum)
    print("Regional Bengali speech is ready. Reload the complaint form.")
