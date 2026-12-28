import { readFile } from "node:fs/promises";
import { normalizeDialect } from "./dialects.js";

export function cosine(a, b) {
  return a.reduce((sum, value, i) => sum + value * b[i], 0);
}

export async function encode(embed, texts) {
  const vectors = [];
  for (let i = 0; i < texts.length; i += 8) {
    const batch = texts.slice(i, i + 8).map((text) => "query: " + text);
    const output = await embed(batch, { pooling: "mean", normalize: true });
    vectors.push(...output.tolist());
  }
  return vectors;
}

export async function trainClassifier(embed) {
  const file = new URL("../../data/complaints.bn.json", import.meta.url);
  const data = JSON.parse(await readFile(file, "utf8"));
  const classes = [];
  for (const [category, examples] of Object.entries(data)) {
    const samples = await encode(embed, examples.map((text) => normalizeDialect(text).text));
    const sum = samples.reduce((a, b) => a.map((value, i) => value + b[i]));
    const norm = Math.hypot(...sum);
    classes.push({ category, center: sum.map((value) => value / norm), samples });
  }

  return (query) => {
    const scores = classes.map(({ category, center, samples }) => {
      const nearest = Math.max(...samples.map((sample) => cosine(query, sample)));
      const score = (cosine(query, center) + nearest) / 2;
      return { category, score };
    }).sort((a, b) => b.score - a.score);
    return { ...scores[0], margin: scores[0].score - scores[1].score };
  };
}

export function splitComplaint(text) {
  const chunks = [];
  let rest = text;
  while (rest.length > 180) {
    const window = rest.slice(0, 180);
    const boundary = Math.max(window.lastIndexOf("।"), window.lastIndexOf("."), window.lastIndexOf("!"));
    if (boundary >= 60) {
      chunks.push(window.slice(0, boundary + 1));
      rest = rest.slice(boundary + 1).trimStart();
    } else {
      const end = window.lastIndexOf(" ") > 100 ? window.lastIndexOf(" ") : 180;
      chunks.push(window.slice(0, end));
      rest = rest.slice(end - 30).trimStart();
    }
  }
  chunks.push(rest);
  return chunks;
}
