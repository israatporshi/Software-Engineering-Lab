import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { WhisperFeatureExtractor } from "@huggingface/transformers";
import { InferenceSession, Tensor } from "onnxruntime-node";

const samplesPerFrame = 320;
const silenceThreshold = 0.002;
const revision = "3d263bde68de385106003ebff7afd7ac94a0f6bb";
const baseUrl = `https://huggingface.co/Noobbbbb/whisper-small-bn-ctc-lite/resolve/${revision}/onnx`;
const cache = `.cache/bangla-speech/${revision}`;
let modelPromise;

async function modelFile(name) {
  const path = `${cache}/${name}`;
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const response = await fetch(`${baseUrl}/${name}`, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error(`Could not download ${name}: ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, data);
  await rename(temp, path);
  return data;
}

async function loadModel() {
  await mkdir(cache, { recursive: true });
  const [weights, config, vocab, marks] = await Promise.all([
    modelFile("model_int8.onnx"),
    modelFile("preprocessor_config.json"),
    modelFile("vocab.json"),
    modelFile("marks.json"),
  ]);
  return {
    session: await InferenceSession.create(weights, { intraOpNumThreads: 2 }),
    extractor: new WhisperFeatureExtractor(JSON.parse(config)),
    vocab: JSON.parse(vocab),
    punctuationBoost: JSON.parse(marks).mark_push,
  };
}

function decode(scores, vocab, punctuationBoost) {
  let text = "";
  let previous = 0;
  for (let frame = 0; frame < scores.length; frame += vocab.length) {
    let best = 0;
    let highest = scores[frame];
    for (let i = 1; i < vocab.length; i++) {
      const boost = "।,?!".includes(vocab[i]) ? punctuationBoost : 0;
      const score = scores[frame + i] + boost;
      if (score > highest) {
        highest = score;
        best = i;
      }
    }
    if (best !== 0 && best !== previous) text += vocab[best];
    previous = best;
  }
  return text.trim();
}

export function prepareSpeech() {
  modelPromise ??= loadModel().catch((error) => {
    modelPromise = null;
    throw error;
  });
  return modelPromise;
}

export async function transcribePcm16(audio) {
  const samples = new Float32Array(audio.length / 2);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = audio.readInt16LE(i * 2) / 32768;
  }
  if (!samples.some((sample) => Math.abs(sample) > silenceThreshold)) return "";
  return transcribeBangla(samples);
}

export async function transcribeBangla(samples) {
  const { session, extractor, vocab, punctuationBoost } = await prepareSpeech();
  const frameCount = Math.ceil(samples.length / samplesPerFrame);
  const { input_features: mel } = await extractor(samples, {
    max_length: frameCount * samplesPerFrame,
  });
  const result = await session.run({ mel: new Tensor("float32", mel.data, mel.dims) });
  return decode(result[session.outputNames[0]].data, vocab, punctuationBoost);
}
