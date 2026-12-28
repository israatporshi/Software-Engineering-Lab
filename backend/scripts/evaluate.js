import { readFile } from "node:fs/promises";
import { departments } from "../src/analysis/departments.js";
import { analyzeComplaint } from "../src/analysis/routing.js";

const catalog = departments.map((item, i) => ({
  categoryName: item.category,
  department: { departmentName: item.name, departmentId: i + 1, isActive: true },
}));
const suite = process.argv.includes("--extra") ? "routing-extra" : "routing-cases";
const file = new URL("../tests/" + suite + ".json", import.meta.url);
const cases = JSON.parse(await readFile(file, "utf8"));
const trainingFile = new URL("../data/complaints.bn.json", import.meta.url);
const samples = Object.values(JSON.parse(await readFile(trainingFile, "utf8"))).flat();
const training = new Set(samples.map((text) => text.normalize("NFC")));
if (cases.some(([, text]) => training.has(text.normalize("NFC")))) {
  throw new Error("Evaluation includes a training example");
}
let correct = 0, automatic = 0, wrong = 0, mixed = 0, reviewed = 0;

for (const [i, [expected, text]] of cases.entries()) {
  const result = await analyzeComplaint(text, catalog);
  const review = result.needsHumanReview;
  if (expected === "REVIEW") {
    mixed++;
    if (review) reviewed++;
  } else if (expected === result.category) correct++;
  if (!review) {
    automatic++;
    if (expected !== result.category) wrong++;
  }
  console.log(i + 1, expected, result.category, result.confidence, review ? "review" : "eligible");
}
console.log({ single: cases.length - mixed, correct, mixed, reviewed, automatic, wrong });
