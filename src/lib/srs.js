// Spaced-repetition core + shared helpers. No external dependencies.

export const DAY = 86400000;
export const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const todayStart = () => startOfDay();

export const uid = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0; const v = c === "x" ? r : (r & 0x3) | 0x8; return v.toString(16);
  });
};

export const norm = (s) => (s || "").toLowerCase().replace(/[^\w\s']/g, " ").replace(/\s+/g, " ").trim();
export const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const fmtDue = (due) => {
  const d = Math.round((startOfDay(due) - todayStart()) / DAY);
  if (d <= 0) return "Due now";
  if (d === 1) return "Tomorrow";
  if (d < 7) return `In ${d} days`;
  if (d < 30) { const w = Math.round(d / 7); return `In ${w} week${w > 1 ? "s" : ""}`; }
  const m = Math.round(d / 30); return `In ${m} month${m > 1 ? "s" : ""}`;
};

// grade: 2 = Again, 3 = Hard, 4 = Good, 5 = Easy
export function scheduleNext(word, grade) {
  let { reps, interval, ease } = word;
  const q = grade;
  ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (ease < 1.3) ease = 1.3;
  let again = false;
  if (q < 3) { reps = 0; interval = 0; again = true; }
  else {
    if (reps === 0) interval = q === 5 ? 4 : 1;
    else if (reps === 1) interval = 6;
    else if (q === 3) interval = Math.max(interval + 1, Math.round(interval * 1.2));
    else interval = Math.round(interval * ease);
    if (q === 5 && reps >= 1) interval = Math.round(interval * 1.15);
    reps += 1;
  }
  const due = again ? todayStart() : todayStart() + interval * DAY;
  return { ...word, reps, interval, ease, due, lastReviewed: Date.now() };
}

export const blankWord = () => ({
  id: uid(), term: "", pos: "", ipa: "", meaning: "",
  synonyms: [], antonyms: [], examples: [], parts: [], audio: "",
  reps: 0, interval: 0, ease: 2.5, due: todayStart(),
  createdAt: Date.now(), lastReviewed: null,
});

export const SAMPLES = [
  { term: "mitigate", pos: "verb", ipa: "ˈmɪtɪɡeɪt", meaning: "To make something less severe, harmful, or painful.",
    synonyms: ["alleviate", "lessen", "reduce", "ease"], antonyms: ["aggravate", "intensify", "worsen"],
    examples: ["Planting trees can help mitigate the effects of climate change.", "The firm took steps to mitigate its financial risks."] },
  { term: "ubiquitous", pos: "adjective", ipa: "juːˈbɪkwɪtəs", meaning: "Present, appearing, or found everywhere.",
    synonyms: ["omnipresent", "pervasive", "universal", "widespread"], antonyms: ["rare", "scarce", "uncommon"],
    examples: ["Smartphones have become ubiquitous in modern life.", "Coffee shops are ubiquitous in this part of the city."] },
  { term: "scrutinise", pos: "verb", ipa: "ˈskruːtɪnaɪz", meaning: "To examine or inspect something closely and thoroughly.",
    synonyms: ["examine", "inspect", "analyse", "scan"], antonyms: ["skim", "glance over", "ignore"],
    examples: ["Auditors scrutinise every transaction for errors.", "The proposal was scrutinised by a panel of experts."] },
  { term: "plausible", pos: "adjective", ipa: "ˈplɔːzəbl", meaning: "Seeming reasonable, believable, or probable.",
    synonyms: ["credible", "believable", "convincing", "reasonable"], antonyms: ["implausible", "unlikely", "far-fetched"],
    examples: ["She gave a plausible explanation for her absence.", "The theory sounds plausible but lacks firm evidence."] },
  { term: "deteriorate", pos: "verb", ipa: "dɪˈtɪəriəreɪt", meaning: "To become progressively worse.",
    synonyms: ["worsen", "decline", "degrade", "regress"], antonyms: ["improve", "recover", "ameliorate"],
    examples: ["His health began to deteriorate after the surgery.", "Relations between the two countries deteriorated rapidly."] },
  { term: "advocate", pos: "verb", ipa: "ˈædvəkeɪt", meaning: "To publicly recommend or support something.",
    synonyms: ["champion", "endorse", "promote", "support"], antonyms: ["oppose", "discourage", "denounce"],
    examples: ["Many experts advocate a balanced diet and regular exercise.", "She advocates for greater investment in renewable energy."] },
].map((s) => ({ ...blankWord(), ...s }));
