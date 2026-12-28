import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const folder = new URL("../../.cache/regional/", import.meta.url);
const executable = process.platform === "win32" ? "Scripts/python.exe" : "bin/python";
const python = fileURLToPath(new URL("venv/" + executable, folder));
const script = fileURLToPath(new URL("./regionalSpeech.py", import.meta.url));
const files = ["model.bin", "config.json", "tokenizer.json", "preprocessor_config.json", "vocabulary.json"];
let worker;
let idleTimer;
let pending;

export function regionalAvailable() {
  return existsSync(python) && files.every((name) => existsSync(new URL("model/" + name, folder)));
}

function release() {
  clearTimeout(idleTimer);
  worker?.kill();
  worker = null;
}

function fail() {
  release();
  if (!pending) return;
  clearTimeout(pending.timer);
  pending.reject(new Error("Regional speech unavailable"));
  pending = null;
}

function startWorker() {
  const child = spawn(python, ["-B", script], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const onFailure = () => {
    if (child === worker) fail();
  };
  child.on("error", onFailure);
  child.stdin.on("error", onFailure);
  child.once("exit", onFailure);
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    if (child !== worker || !pending) return;
    try {
      const { transcript } = JSON.parse(line);
      if (typeof transcript !== "string") return fail();
      clearTimeout(pending.timer);
      pending.resolve(transcript);
      pending = null;
      idleTimer = setTimeout(release, 90000);
    } catch {
      fail();
    }
  });
  return child;
}

export async function transcribeRegional(audio) {
  if (!regionalAvailable()) throw new Error("Regional speech not installed");
  if (pending) throw new Error("Regional speech busy");
  let speech = false;
  for (let i = 0; i < audio.length; i += 2) {
    if (Math.abs(audio.readInt16LE(i)) > 65) {
      speech = true;
      break;
    }
  }
  if (!speech) return "";
  clearTimeout(idleTimer);
  worker ??= startWorker();
  return new Promise((resolve, reject) => {
    pending = { resolve, reject, timer: setTimeout(fail, 100000) };
    worker.stdin.write(audio.toString("base64") + "\n");
  });
}

process.once("exit", release);
