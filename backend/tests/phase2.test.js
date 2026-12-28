import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { test, after } from "node:test";
import { startLocalDatabase } from "../scripts/localDatabase.js";
import {
  complaintIntent,
  normalizeBangla,
  extractDuration,
  extractLocation,
  severityOf,
} from "../src/analysis/bengali.js";
import { analyzeComplaint } from "../src/analysis/routing.js";
import { departments } from "../src/analysis/departments.js";

let database, server, api, cookie;

async function request(path, body, session = cookie) {
  const headers = {};
  if (session) headers.cookie = session;
  const audio = Buffer.isBuffer(body);
  if (body) headers["Content-Type"] = audio ? "application/octet-stream" : "application/json";
  const response = await fetch(api + path, {
    headers,
    method: body ? "POST" : "GET",
    body: audio ? body : JSON.stringify(body),
  });
  const data = await response.json();
  return { status: response.status, data, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

async function citizen() {
  if (server) return;
  database = await startLocalDatabase();
  const { default: app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  api = "http://127.0.0.1:" + server.address().port + "/api";
  const credentials = { phone: "01000000001", password: "Test-local-01" };
  const registration = await request("/auth/register", { ...credentials, fullName: "Speech test" });
  assert.equal(registration.status, 201);
  const login = await request("/auth/login", { ...credentials, identifier: credentials.phone });
  assert.equal(login.status, 200);
  cookie = login.cookie;
}

after(async () => {
  server?.close();
  await database?.close();
});

const water = "মিরপুরে তিন দিন ধরে পানি আসছে না।";
const clip = new URL("./fixtures/mirpur-water.wav", import.meta.url);

const regionalAudio = [
  ["bridge", "ROAD_DAMAGE", "সাঁকো ভেঙে গেছে", null],
  ["drain", "DRAINAGE", "পানি জমে আছে", "বরিশাল"],
  ["water", "WATER_SUPPLY", "পানি নেই", null],
  ["current", "ELECTRICITY", "বিদ্যুৎ নেই", "সিলেট"],
  ["waste", "WASTE_MANAGEMENT", "ময়লা নিতে", null],
  ["pole", "ELECTRICITY", "খুঁটি ভেঙে গেছে", "রংপুর"],
  ["road", "ROAD_DAMAGE", "রাস্তা ভেঙে গেছে", null],
  ["pipe", "WATER_SUPPLY", "পাইপ ফেটে গেছে", null],
  ["power", "ELECTRICITY", "বিদ্যুৎ নেই", null],
  ["tap", "WATER_SUPPLY", "পানি নেই", null],
];

test("01 Bengali speech, silence, invalid audio and authentication", async () => {
  await citizen();
  const audio = (await readFile(clip)).subarray(44);
  const path = "/complaints/transcribe";
  assert.equal((await request(path, audio, null)).status, 401);
  assert.equal((await request(path, Buffer.alloc(17))).status, 400);
  assert.equal((await request(path, Buffer.alloc(32000))).status, 422);
  const result = await request(path, audio);
  assert.equal(result.status, 200);
  assert.equal(result.data.data.transcript, water);
});

test("02 Dialect and informal expressions keep their meaning", () => {
  for (const [spoken, expected] of [
    ["আমাগো এলাকাত পানি আইতাছে না", "আমাদের এলাকায় পানি আসছে না"],
    ["রাস্তাডা ভাইঙ্গা গেছে", "রাস্তা ভেঙে গেছে"],
    ["সিলেটে কারেন্ট নাই", "সিলেটে বিদ্যুৎ নেই"],
    ["আঁরার ফানি নাই", "আমাদের পানি নেই"],
    ["মুই তিন দিন ধইরা পানি পাইতাছি না", "আমি তিন দিন ধরে পানি পাচ্ছি না"],
    ["ড্রেনডা দিয়া পানি যাইতাছে না", "ড্রেন দিয়ে পানি যাচ্ছে না"],
    ["জইমা আছে", "জমে আছে"],
    ["জইমা রইছে", "জমে আছে"],
    ["Mirpur e pani nai", "Mirpur e পানি নেই"],
    ["পানির লাইন ছিঁড়ে গেছে", "পানির লাইন ছিঁড়ে গেছে"],
  ])
    assert.equal(normalizeBangla(spoken), expected.normalize("NFC"));
});

test("03 Complaint intent, affected service and duration", () => {
  const category = (code) => departments.find((item) => item.category === code);
  assert.equal(complaintIntent(water, category("WATER_SUPPLY")), "পানি সরবরাহ স্বাভাবিক করা");
  assert.equal(complaintIntent("পাইপ ফেটে গেছে", category("WATER_SUPPLY")), "পানির পাইপ মেরামত");
  assert.match(complaintIntent("বিদ্যুতের তার ছিঁড়ে পড়েছে", category("ELECTRICITY")), /ঝুঁকি/);
  assert.equal(complaintIntent("অজানা সমস্যা", null), "অভিযোগ যাচাই");
  assert.equal(
    complaintIntent("আগুন লাগেনি, শুধু লোডশেডিং হচ্ছে", category("ELECTRICITY")),
    "বিদ্যুৎ সরবরাহ স্বাভাবিক করা",
  );
  assert.equal(extractDuration(water), "তিন দিন");
  assert.equal(extractDuration("১২ ঘণ্টা ধরে"), "12 ঘণ্টা");
  assert.equal(extractDuration("উত্তরা সেক্টর ৭"), null);
});

const catalog = departments.map((entry, index) => ({
  categoryId: index + 11,
  categoryName: entry.category,
  department: { departmentId: BigInt(index + 20), departmentName: entry.name, isActive: true },
}));

test("04 E5 classification covers each service and unknown complaints", async () => {
  const cases = [
    ["মিরপুর দশ নম্বরে তিন দিন ধইরা পানি আইতাছে না", "WATER_SUPPLY"],
    ["আমাগো রাস্তাডা ভাইঙ্গা গেছে", "ROAD_DAMAGE"],
    ["রাস্তায় পানি জমেছে ড্রেন বন্ধ", "DRAINAGE"],
    ["বিদ্যুতের তার ছিঁড়ে রাস্তায় পড়ে আছে", "ELECTRICITY"],
    ["বাজারের পাশে আবর্জনা পচে দুর্গন্ধ হচ্ছে", "WASTE_MANAGEMENT"],
    ["সিলেটে ড্রেইন দিয়া পানি যায় না", "DRAINAGE"],
    ["আজকে গ্যাস নেই", "OTHER"],
    ["ময়লা পানি আসছে", "WATER_SUPPLY"],
    ["কল থেকে দূষিত পানি আসছে", "WATER_SUPPLY"],
    ["ঢাকায় আজকে গ্যাস নেই, পানি আছে", "OTHER"],
    ["মিরপুরে তিন দিন ধরে গ্যাস আসছে না", "OTHER"],
    ["পানি আছে, বিদ্যুৎ নেই", "ELECTRICITY"],
    ["বিদ্যুৎ আছে কিন্তু পানি নেই", "WATER_SUPPLY"],
    ["সিলেটে বৃষ্টির পানি নামছে না", "DRAINAGE"],
    ["ঢাকার রাস্তায় হাঁটু পানি", "DRAINAGE"],
    ["একটা সমস্যা হয়েছে", "OTHER"],
    ["পানির পাইপ ফেটে রাস্তায় পানি জমেছে", "WATER_SUPPLY"],
    ["আমাদের এলাকায় তিন দিন ধরে পানির কল নষ্ট", "WATER_SUPPLY"],
    ["মিরপুরে গ্যাসের পাইপ লিক হয়েছে", "OTHER"],
    ["রাস্তার বাতি জ্বলে না", "ELECTRICITY"],
    ["Amader elakay current nai", "ELECTRICITY"],
  ];
  for (const [text, expected] of cases) {
    const analysis = await analyzeComplaint(text, catalog);
    assert.equal(analysis.category, expected, text);
  }
});

test("05 Locations, street numbers, landmarks and missing addresses", () => {
  for (const [text, expected] of [
    ["মিরপুর দশ নম্বরে পানি নেই", "মিরপুর দশ"],
    ["ঢাকার ধানমন্ডি ২৭ নম্বরে", "ঢাকা, ধানমন্ডি ২৭"],
    ["উত্তরা সেক্টর ৭ এ ময়লা", "উত্তরা সেক্টর ৭"],
    ["সিলেটে ১২ দিন ধরে", "সিলেট"],
    ["কুমিল্লায় রাস্তা ভেঙে গেছে", "কুমিল্লা"],
    ["চকবাজার এলাকায় পানি নেই", "চকবাজার"],
    ["নতুন বাজারের সামনে", "নতুন বাজার"],
    ["Mirpur 10, Dhaka", "Mirpur 10, Dhaka"],
    ["রাজশাহীতে পাইপ ফেটে গেছে", "রাজশাহী"],
    ["আমার এলাকায় সমস্যা হচ্ছে", null],
    ["তিন দিন পানি নেই", null],
  ])
    assert.equal(extractLocation(normalizeBangla(text)), expected?.normalize("NFC") ?? null, text);
});

test("06 Severity covers all levels and does not read রাস্তার as a wire", () => {
  for (const [text, expected] of [
    ["সামান্য ময়লা পড়ে আছে", "LOW"],
    ["রাস্তার পাশে ময়লা পড়ে আছে", "MEDIUM"],
    ["এক দিন পানি নেই", "MEDIUM"],
    ["মিরপুরে ৪৮ ঘণ্টা ধরে পানি নেই", "HIGH"],
    ["আগুন লাগেনি, শুধু লোডশেডিং হচ্ছে", "MEDIUM"],
    ["মিরপুরে আগুন লাগে নাই, শুধু লোডশেডিং হচ্ছে", "MEDIUM"],
    ["ড্রেন বন্ধ", "MEDIUM"],
    ["তিন দিন পানি নেই", "HIGH"],
    ["দূষিত পানি সরবরাহ হচ্ছে", "HIGH"],
    ["বিদ্যুতের তার ছিঁড়ে রাস্তায় পড়ে আছে", "CRITICAL"],
    ["ট্রান্সফরমারে আগুন লেগেছে", "CRITICAL"],
  ]) {
    const normalized = normalizeBangla(text);
    assert.equal(severityOf(normalized, extractDuration(normalized)), expected, text);
  }
});

test("07 Department knowledge base matches database mappings on repeat setup", async () => {
  await citizen();
  const { seedCatalog } = await import("../scripts/seed.js");
  await seedCatalog(database.prisma);
  const categories = await database.prisma.category.findMany({ include: { department: true } });
  assert.equal(categories.length, 6);
  for (const entry of departments) {
    const record = categories.find((item) => item.categoryName === entry.category);
    assert.equal(record.department.departmentName, entry.name);
    assert.equal(record.department.description, entry.scope);
    assert.ok(entry.examples.length >= 3);
    assert.ok(entry.terms.length && entry.clues.length && entry.service);
  }
  assert.equal(categories.find((item) => item.categoryName === "OTHER").departmentId, null);
});

test("08 RAG retrieves two ranked sources and grounds generation in them", async () => {
  for (const [description, name] of [
    [water, "Water Supply Department"],
    ["রাস্তায় বড় গর্ত হয়েছে", "Roads Department"],
    ["ড্রেন বন্ধ হয়ে গেছে", "Drainage Department"],
    ["ধানমন্ডিতে কারেন্ট নাই", "Electricity Department"],
    ["ময়লা নিতে আসে না", "Waste Management Department"],
  ]) {
    const result = await analyzeComplaint(description, catalog);
    assert.equal(result.retrieval.length, 2);
    assert.equal(result.retrieval[0].department, name, description);
    assert.equal(result.generatedDepartment, name, description);
    assert.ok(result.retrieval.every((item) => item.evidence && item.similarity > 0 && item.similarity <= 1));
  }
});

test("09 Route confidence, ambiguous reports, stale mappings and human review", async () => {
  const confident = await analyzeComplaint(water, catalog);
  assert.equal(confident.departmentName, "Water Supply Department");
  assert.equal(confident.departmentId, "21");
  assert.equal(confident.categoryId, 12);
  assert.ok(confident.confidence >= 0.85 && confident.confidence <= 1);
  assert.equal(confident.needsHumanReview, false);

  const ambiguous = await analyzeComplaint("পানি নাই কারেন্টও নাই", catalog);
  assert.equal(ambiguous.needsHumanReview, true);
  assert.ok(ambiguous.confidence < 0.6);

  const unknown = await analyzeComplaint("আমার এলাকায় সমস্যা হচ্ছে", catalog);
  assert.equal(unknown.departmentId, null);
  assert.equal(unknown.needsHumanReview, true);
  const stale = await analyzeComplaint(water, []);
  assert.equal(stale.departmentId, null);
  assert.equal(stale.needsHumanReview, true);
  const inactive = structuredClone(catalog);
  inactive.find((item) => item.categoryName === "WATER_SUPPLY").department.isActive = false;
  const disabled = await analyzeComplaint(water, inactive);
  assert.equal(disabled.departmentId, null);
  assert.equal(disabled.needsHumanReview, true);
  const gas = await analyzeComplaint("ঢাকায় আজকে গ্যাস নেই, পানি আছে", catalog);
  assert.equal(gas.departmentId, null);
  assert.equal(gas.needsHumanReview, true);

  await citizen();
  const result = await request("/complaints/analyze", { description: water });
  assert.equal(result.status, 200);
  assert.equal(result.data.analysis.departmentName, confident.departmentName);
  assert.equal((await request("/complaints/analyze", { description: water }, null)).status, 401);
  assert.equal((await request("/complaints/analyze", { description: "  " })).status, 400);
  const submitted = await request("/complaints", {
    title: "পরীক্ষা",
    description: water,
    categoryName: "ELECTRICITY",
    analysis: { confidence: 1, departmentId: "999" },
  });
  assert.equal(submitted.status, 201);
  const complaint = submitted.data.data.complaint;
  assert.equal(complaint.status, "NEEDS_REVIEW");
  assert.equal(complaint.analysis.needsHumanReview, true);
  assert.equal(complaint.departmentId, null);
  assert.equal(complaint.inputType, "TEXT");
  assert.notEqual(complaint.analysis.departmentId, "999");
});

test("10 Review and submit a corrected voice complaint, then reload the result", async () => {
  await citizen();
  const recording = (await readFile(clip)).subarray(44);
  const audio = await request("/complaints/transcribe", recording);
  const originalTranscript = audio.data.data.transcript;
  const description = originalTranscript.replace("মিরপুরে", "মিরপুর ১০ নম্বরে");
  const preview = await request("/complaints/analyze", { description });
  const analysis = preview.data.analysis;
  assert.equal(analysis.locationAddress, "মিরপুর ১০");
  assert.equal(analysis.severity, "HIGH");
  assert.equal(analysis.category, "WATER_SUPPLY");
  assert.equal(analysis.departmentName, "Water Supply Department");
  assert.ok(analysis.confidence > 0);
  const report = await request("/complaints", {
    title: "পানি",
    description,
    originalTranscript,
    categoryName: analysis.category,
  });
  assert.equal(report.status, 201);
  const saved = report.data.data.complaint;
  const result = await request("/complaints/" + saved.complaintId);
  const details = result.data.data.complaint;
  assert.equal(details.originalTranscript, water);
  assert.equal(details.description, description);
  assert.equal(details.inputType, "VOICE");
  assert.equal(details.locationAddress, "মিরপুর ১০");
  assert.equal(details.severity, "HIGH");
  assert.deepEqual(details.analysis, analysis);
  assert.equal(saved.status, "ASSIGNED");
  assert.equal(saved.departmentId, analysis.departmentId);
  assert.equal(details.department.departmentName, analysis.departmentName);
  const history = await request("/complaints/" + saved.complaintId + "/history");
  assert.deepEqual(history.data.data.history.map((entry) => entry.newStatus), ["SUBMITTED", "ASSIGNED"]);
  const list = await request("/complaints/my-complaints");
  const card = list.data.data.complaints.find((item) => item.complaintId === saved.complaintId);
  assert.equal(card.department.departmentName, analysis.departmentName);
  assert.equal(card.status, "ASSIGNED");
});

test("Speech model selection is authenticated and rejects unknown engines", async () => {
  await citizen();
  const path = "/complaints/transcribe";
  const options = await request(path + "/options");
  assert.equal(options.status, 200);
  assert.equal(typeof options.data.regional, "boolean");
  assert.equal((await request(path + "/options", undefined, "")).status, 401);
  const audio = (await readFile(clip)).subarray(44);
  assert.equal((await request(path + "?engine=invalid", audio)).status, 400);
  const standard = await request(path + "?engine=standard", audio);
  assert.equal(standard.data.data.engine, "standard");
  assert.equal(standard.data.data.transcript, water);
  const silence = await request(path + "?engine=regional", Buffer.alloc(32000));
  assert.equal(silence.status, options.data.regional ? 422 : 503);
});

test("Indirect wording suggests water without automatic assignment", async () => {
  await citizen();
  const description = "বগুড়ায় আমাদের মহল্লায় গত তিন দিন ধরে কল খুললে এক ফোঁটাও বের হয় না। বাচ্চাদের নিয়ে খুব বিপদে আছি।";
  const response = await request("/complaints", { title: "বগুড়া", description });
  const saved = response.data.data.complaint;
  assert.equal(saved.analysis.category, "WATER_SUPPLY");
  assert.equal(saved.departmentId, null);
  assert.equal(saved.status, "NEEDS_REVIEW");
});

test("Long reports include the last paragraph and flag separate problems", async () => {
  await citizen();
  const background = "এই বিষয়ে স্থানীয় বাসিন্দারা ইতিমধ্যে কয়েকবার কথা বলেছেন। ".repeat(60);
  const description = background + "এলাকার ডাস্টবিন উপচে পড়ছে।";
  const report = await request("/complaints", { title: "পরিষ্কার চাই", description });
  assert.equal(report.status, 201);
  const saved = report.data.data.complaint;
  assert.equal(saved.description, description);
  assert.equal(saved.analysis.category, "WASTE_MANAGEMENT");
  assert.match(saved.analysis.matchedText, /ডাস্টবিন/);
  assert.equal(saved.status, "ASSIGNED");
  const mixed = await analyzeComplaint("এলাকায় বিদ্যুৎ নেই। " + description, catalog);
  assert.equal(mixed.needsHumanReview, true);
  const tooLong = { title: "test", description: "a".repeat(5001) };
  assert.equal((await request("/complaints/analyze", tooLong)).status, 400);
  assert.equal((await request("/complaints", tooLong)).status, 400);
});

for (const [file, category, phrase, location] of regionalAudio) {
  test(`Synthetic Bengali audio: ${file} reaches ${category}`, async () => {
    await citizen();
    const path = new URL(`./fixtures/dialects/${file}.wav`, import.meta.url);
    const pcm = (await readFile(path)).subarray(44);
    const voice = await request("/complaints/transcribe", pcm);
    assert.equal(voice.status, 200);
    const description = voice.data.data.transcript;
    const preview = await request("/complaints/analyze", { description });
    assert.equal(preview.status, 200);
    const result = preview.data.analysis;
    assert.equal(result.category, category, description);
    assert.equal(result.locationAddress, location?.normalize("NFC") ?? null, description);
    assert.ok(result.normalizedText.includes(phrase.normalize("NFC")), result.normalizedText);
    assert.ok(result.dialectChanges.length > 0);
    assert.ok(result.departmentName);
  });
}
