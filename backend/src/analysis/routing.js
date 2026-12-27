import { pipeline } from "@huggingface/transformers";
import { departments } from "./departments.js";
import {
  complaintIntent,
  extractDuration,
  extractLocation,
  normalizeBangla,
  problemText,
  severityOf,
} from "./bengali.js";

const options = {
  cache_dir: "./.cache/models",
  dtype: "q8",
  session_options: { intraOpNumThreads: 2 },
};
const embeddingOptions = { pooling: "mean", normalize: true };
const reviewThreshold = 0.85;
let ready;

async function loadModels() {
  const [embed, generate] = await Promise.all([
    pipeline("feature-extraction", "Xenova/multilingual-e5-small", {
      ...options,
      revision: "761b726dd34fb83930e26aab4e9ac3899aa1fa78",
    }),
    pipeline("text2text-generation", "Xenova/flan-t5-small", {
      ...options,
      revision: "311454e83bc784267fd7eef5940ee854144abbec",
    }),
  ]);
  const passages = departments.flatMap((entry) =>
    entry.examples.map((text) => "passage: " + text.normalize("NFC")),
  );
  const embeddings = await embed(passages, embeddingOptions);
  const vectors = embeddings.tolist();
  let start = 0;
  const index = departments.map((entry) => {
    const end = start + entry.examples.length;
    const exampleVectors = vectors.slice(start, end);
    start = end;
    return { entry, exampleVectors };
  });
  return { embed, generate, index };
}

export function prepareAnalysis() {
  ready ??= loadModels().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

function evidenceFor(entry, text) {
  const matches = (term) => text.includes(term.normalize("NFC"));
  if (!entry.terms.some(matches)) return 0;
  const hasClue = entry.clues.some(matches);
  if (entry.category === "WATER_SUPPLY" && /গ্যাস|\bgas\b/i.test(text) && !/পানি|জল|water/i.test(text)) {
    return 0;
  }
  if (entry.category === "ROAD_DAMAGE" && !hasClue && !matches("pothole")) return 0.15;
  if (entry.category === "WATER_SUPPLY" && !hasClue && !matches("নলকূপ")) return 0.12;
  if (
    entry.category === "DRAINAGE" &&
    /পাইপ|পানির লাইন|নলকূপ/.test(text) &&
    /ফেটে|লিক|ভেঙে/.test(text) &&
    !/ড্রেন|নালা|নর্দমা/.test(text)
  ) {
    return 0;
  }
  if (entry.category === "WASTE_MANAGEMENT" && /ময়লা পানি|পানিতে ময়লা/u.test(text)) return 0.1;
  return hasClue ? 1 : 0.65;
}

function cosineSimilarity(vector, query) {
  return vector.reduce((sum, value, i) => sum + value * query[i], 0);
}

async function retrieve(text, models) {
  const query = await models.embed("query: " + text, embeddingOptions);
  const lowerText = text.toLowerCase();
  return models.index
    .map(({ entry, exampleVectors }) => {
      const scores = exampleVectors.map((vector) => cosineSimilarity(vector, query.data));
      const similarity = Math.max(...scores);
      const evidence = evidenceFor(entry, lowerText);
      return { entry, similarity, evidence, rank: similarity + 0.18 * evidence };
    })
    .sort((a, b) => b.rank - a.rank);
}

async function generateRecommendation(generate, candidates) {
  const context = candidates.map(({ entry }) => `${entry.name} handles ${entry.service}.`).join(" ");
  const question = `Who handles ${candidates[0].entry.issue}?`;
  const [reply] = await generate(`Context: ${context} Question: ${question}`, {
    max_new_tokens: 16,
    do_sample: false,
  });
  const normalize = (value) =>
    value
      .trim()
      .toLowerCase()
      .replace(/\.$/, "")
      .replace(/ department$/, "");
  const answer = normalize(reply.generated_text);
  return candidates.find(({ entry }) => normalize(entry.name) === answer)?.entry;
}

function predictDepartment(problem, best, margin) {
  if (best.evidence >= 0.6) return best.entry;
  const outOfScope = /গ্যাস|ইন্টারনেট|টেলিফোন|\bgas\b/i.test(problem);
  if (outOfScope || best.similarity < 0.88 || margin < 0.04) return null;
  return best.entry;
}

function routingConfidence(best, margin, { mapped, ambiguous, agreement }) {
  if (!mapped) return 0;
  let ceiling = 0.99;
  if (ambiguous) ceiling = 0.59;
  else if (!agreement) ceiling = 0.79;
  const score = 0.5 * best.similarity + 0.3 * best.evidence + Math.min(0.2, margin);
  return Math.round(100 * Math.min(ceiling, Math.max(0, score))) / 100;
}

function routingReason(prediction, mapped, ambiguous) {
  if (ambiguous) return "একাধিক বিভাগের কাজের সঙ্গে মিল আছে। একজন অপারেটর যাচাই করবেন।";
  if (!prediction) return "অভিযোগটি কোন বিভাগের তা নির্ধারণের জন্য আরও তথ্য প্রয়োজন।";
  if (!mapped) return "সক্রিয় বিভাগের সঙ্গে এই অভিযোগের মিল যাচাই করা প্রয়োজন।";
  return prediction.scope;
}

export async function analyzeComplaint(description, catalog) {
  const text = normalizeBangla(description);
  const duration = extractDuration(text);
  const problem = problemText(text);
  const models = await prepareAnalysis();
  const ranked = await retrieve(problem, models);
  const candidates = ranked.slice(0, 2);
  const [best, second] = candidates;
  const margin = best.rank - second.rank;
  const prediction = predictDepartment(problem, best, margin);
  const generated = prediction ? await generateRecommendation(models.generate, candidates) : null;

  const category = prediction?.category ?? "OTHER";
  const record = catalog.find((item) => item.categoryName === category);
  const department = record?.department;
  const mapped = prediction && department?.isActive && department.departmentName === prediction.name;
  const ambiguous = ranked.filter(({ evidence }) => evidence >= 0.65).length > 1;
  const confidence = routingConfidence(best, margin, { mapped, ambiguous, agreement: generated === prediction });

  return {
    normalizedText: text,
    intent: complaintIntent(text, prediction),
    duration,
    category,
    categoryId: record?.categoryId ?? null,
    categoryLabel: prediction?.label ?? "অন্যান্য",
    locationAddress: extractLocation(text),
    severity: severityOf(text, duration),
    departmentId: mapped ? department.departmentId.toString() : null,
    departmentName: mapped ? department.departmentName : null,
    confidence,
    needsHumanReview: confidence < reviewThreshold,
    reason: routingReason(prediction, mapped, ambiguous),
    retrieval: candidates.map(({ entry, similarity }) => ({
      department: entry.name,
      evidence: entry.scope,
      similarity: Number(similarity.toFixed(3)),
    })),
    generatedDepartment: generated?.name ?? null,
  };
}
