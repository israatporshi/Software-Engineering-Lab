import { normalizeDialect } from "./dialects.js";

export function normalizeBangla(input) {
  return normalizeDialect(input).text;
}

function numberValue(value) {
  return value.replace(/[০-৯]/g, (digit) => digit.charCodeAt(0) - 0x09e6);
}

const places = [
  "কক্সবাজার",
  "চট্টগ্রাম",
  "চিটাগাং",
  "ঢাকা",
  "সিলেট",
  "বরিশাল",
  "রাজশাহী",
  "খুলনা",
  "ময়মনসিংহ",
  "রংপুর",
  "গাজীপুর",
  "কুমিল্লা",
  "বগুড়া",
  "নারায়ণগঞ্জ",
  "নোয়াখালী",
  "ফেনী",
  "কুষ্টিয়া",
  "রাজবাড়ী",
  "উত্তরা",
  "বাড্ডা",
  "মিরপুর",
  "ধানমন্ডি",
  "মোহাম্মদপুর",
  "গুলশান",
  "বনানী",
  "মতিঝিল",
  "যাত্রাবাড়ী",
  "ফার্মগেট",
  "শাহবাগ",
  "মালিবাগ",
  "কুড়িল",
  "সাভার",
  "টঙ্গী",
  "বনশ্রী",
  "বসুন্ধরা",
  "আগারগাঁও",
  "নরসিংদী",
  "জামালপুর",
  "মাদারীপুর",
  "গোপালগঞ্জ",
  "ফরিদপুর",
  "শরীয়তপুর",
  "মুন্সিগঞ্জ",
  "মানিকগঞ্জ",
  "কিশোরগঞ্জ",
  "টাঙ্গাইল",
  "নেত্রকোনা",
  "শেরপুর",
  "লক্ষ্মীপুর",
  "খাগড়াছড়ি",
  "রাঙামাটি",
  "বান্দরবান",
  "ব্রাহ্মণবাড়িয়া",
  "চাঁদপুর",
  "মৌলভীবাজার",
  "হবিগঞ্জ",
  "সুনামগঞ্জ",
  "পটুয়াখালী",
  "পিরোজপুর",
  "ভোলা",
  "বরগুনা",
  "ঝালকাঠি",
  "বাগেরহাট",
  "চুয়াডাঙ্গা",
  "যশোর",
  "ঝিনাইদহ",
  "মাগুরা",
  "মেহেরপুর",
  "নড়াইল",
  "সাতক্ষীরা",
  "জয়পুরহাট",
  "নওগাঁ",
  "নাটোর",
  "চাঁপাইনবাবগঞ্জ",
  "পাবনা",
  "সিরাজগঞ্জ",
  "দিনাজপুর",
  "গাইবান্ধা",
  "কুড়িগ্রাম",
  "লালমনিরহাট",
  "নীলফামারী",
  "পঞ্চগড়",
  "ঠাকুরগাঁও",
  "মহাখালী",
  "রামপুরা",
  "মুগদা",
  "পল্লবী",
  "তেজগাঁও",
  "শ্যামলী",
  "লালবাগ",
  "আজিমপুর",
  "খিলগাঁও",
  "পুরান ঢাকা",
  "মগবাজার",
  "Mirpur",
  "Dhanmondi",
  "Uttara",
  "Gulshan",
  "Dhaka",
  "Sylhet",
  "Chattogram",
  "Khulna",
  "Banani",
].map((name) => name.normalize("NFC"));

const numbers = "এক|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|এগারো|বারো|তেরো|চৌদ্দ|পনেরো|ষোলো|সতেরো|আঠারো|বিশ";
const placePattern = new RegExp(
  `(?<![\\p{L}\\p{M}])(${places.join("|")})(?:তে|য়ে|য়|ে|র|এর|ত)?(?![\\p{L}\\p{M}])` +
    `(?:[ ,–-]*(?:(?:সেক্টর|রোড|ব্লক|ওয়ার্ড|sector|road|block)[ -]*)?(?:[০-৯0-9]+|(?:${numbers})(?=\\s*(?:নম্বর|নং)))(?![০-৯0-9]|\\s*(?:দিন|ঘণ্টা|ঘন্টা|মাস|সপ্তাহ|বছর)))?`,
  "giu",
);

export function extractLocation(text) {
  const matches = Array.from(text.matchAll(placePattern), (match) => {
    const suffix = match[0].slice(match[1].length).replace(/^(?:তে|য়ে|য়|ে|র|এর|ত)/u, "");
    return match[1] + suffix.replace(/^[ ,–-]+/, " ");
  });
  if (matches.length) return [...new Set(matches)].slice(0, 3).join(", ");
  const landmark = text.match(
    /([\p{L}\p{M}]+\s+(?:বাজার|মোড়|সড়ক|গ্রাম|ইউনিয়ন|স্কুল|কলেজ|হাসপাতাল|বাসস্ট্যান্ড|থানা))(?:ের|ে|র|তে)?(?=\s|[।,]|$)/u,
  );
  if (landmark && !/^(আমার|আমাদের|এই|পুরো|একটি) /u.test(landmark[1])) return landmark[1];
  const area = text.match(/(?:^|[।,]\s*|আমাদের |আমি )([\p{L}\p{M}]{3,}?)(?: এলাকায়| গ্রামে| থেকে বলছি)/u);
  const genericAreas = ["আমার", "আমাদের", "এই", "পুরো", "সারা", "এলাকার", "ওই", "এখানে", "সেখানে"];
  return area && !genericAreas.includes(area[1]) ? area[1] : null;
}

export function extractDuration(text) {
  const match = numberValue(text).match(
    /(\d+|এক|দুই|দু|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|কয়েক)\s*(দিন|ঘণ্টা|ঘন্টা|সপ্তাহ|মাস|বছর)/u,
  );
  return match?.[0] ?? null;
}

export function problemText(text) {
  return text
    .replace(/(?:আগুন|স্পার্ক|বিস্ফোরণ|প্রাণহানি)\s*(?:লাগেনি|লাগে (?:নাই|নেই)|হয়নি|হয় নি|নেই|ঘটেনি)/gu, " ")
    .replace(
      /(?<!ময়লা |দূষিত |নোংরা )(?:পানি|বিদ্যুৎ|গ্যাস)\s+(?:আছে|ঠিক আছে|স্বাভাবিক আছে)(?=\s*(?:[,।.!]|কিন্তু|তবে|অথচ|$))/gu,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function complaintIntent(description, prediction) {
  if (!prediction) return "অভিযোগ যাচাই";
  const text = problemText(description);
  switch (prediction.category) {
    case "WATER_SUPPLY":
      if (/পানির কল|কল নষ্ট|টিউবওয়েল নষ্ট|নলকূপ নষ্ট/.test(text)) return "পানির কল মেরামত";
      if (/ফেটেছে|ফেটে|লিক|leak/i.test(text)) return "পানির পাইপ মেরামত";
      if (/দূষিত|ময়লা|দুর্গন্ধ|নোংরা/.test(text)) return "পানির মান পরীক্ষা ও বিশুদ্ধ পানি সরবরাহ";
      return "পানি সরবরাহ স্বাভাবিক করা";
    case "ELECTRICITY":
      if (/সড়কবাতি|রাস্তার বাতি|বাতি জ্বলে না/.test(text)) return "সড়কবাতি মেরামত";
      if (/ছিঁড়|ছিড়|খুঁটি|পড়ে|স্পার্ক|আগুন|wire/i.test(text)) return "বৈদ্যুতিক ঝুঁকি দূর করা";
      return "বিদ্যুৎ সরবরাহ স্বাভাবিক করা";
    case "DRAINAGE":
      if (/ম্যানহোল/.test(text)) return "ম্যানহোল মেরামত";
      break;
    case "ROAD_DAMAGE":
      if (/সাঁকো/.test(text)) return "সাঁকো মেরামত";
      if (/সেতু|ব্রিজ/.test(text)) return "সেতু মেরামত";
      if (/গর্ত|pothole/i.test(text)) return "রাস্তার গর্ত মেরামত";
      break;
  }
  return prediction.intent;
}

function isProlonged(duration) {
  if (!duration) return false;
  if (/ঘণ্টা|ঘন্টা/u.test(duration)) return Number.parseInt(duration, 10) >= 48;
  return !/^(এক|1)\s*দিন/u.test(duration);
}

export function severityOf(description, duration) {
  const text = problemText(description);
  const danger =
    /আগুন|স্পার্ক|বিদ্যুৎস্পৃষ্ট|প্রাণহানি|জীবন ঝুঁকি|বিস্ফোরণ|মারা গে|প্রাণের ঝুঁকি|(?:^|\s)তার.{0,12}(ছিঁড়|ছিড়|পড়ে)|electrocution|live wire|\bfire\b/iu;
  const urgent =
    /জরুরি|বিপদ|গুরুতর|সম্পূর্ণ বন্ধ|দূষিত|অসুস্থ|আহত|বড় গর্ত|চলাচল বন্ধ|তলিয়ে|হাসপাতাল|urgent|dangerous/i;

  if (danger.test(text)) return "CRITICAL";
  if (/খুঁটি (?:ভেঙে|পড়ে)|সাঁকো ভেঙে|সেতু ভেঙে/u.test(text)) return "HIGH";
  if (isProlonged(duration) || urgent.test(text)) return "HIGH";
  if (/সামান্য|ছোট|অল্প|হালকা|minor|small/i.test(text)) return "LOW";
  return "MEDIUM";
}
