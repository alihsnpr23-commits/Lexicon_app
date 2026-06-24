// Word enrichment.
//
// fetchDictionary() uses the Free Dictionary API — no key, no Claude, runs in the
// browser, and is the source of the real audio recordings.
//
// enrichAI() is OPTIONAL. It only runs if you set VITE_USE_AI=true and deploy the
// serverless function in /api/enrich.js (which keeps your Anthropic key server-side).
// With AI off, the app is fully self-sufficient on the dictionary API alone.

const USE_AI = import.meta.env.VITE_USE_AI === "true";

export async function fetchDictionary(term) {
  const res = await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(term.trim().toLowerCase()));
  if (!res.ok) throw new Error("not found");
  const data = await res.json();
  const entry = Array.isArray(data) ? data[0] : null;
  if (!entry) throw new Error("empty");
  const phon = entry.phonetics || [];
  const audio = (phon.find((p) => p.audio && /-uk/i.test(p.audio)) || phon.find((p) => p.audio) || {}).audio || "";
  const ipa = entry.phonetic || (phon.find((p) => p.text) || {}).text || "";
  const m0 = (entry.meanings || [])[0] || {};
  const defs = m0.definitions || [];
  let syn = [...(m0.synonyms || [])], ant = [...(m0.antonyms || [])];
  defs.forEach((d) => { syn.push(...(d.synonyms || [])); ant.push(...(d.antonyms || [])); });
  return {
    pos: m0.partOfSpeech || "",
    ipa: ipa.replace(/^\/|\/$/g, ""),
    meaning: (defs[0] || {}).definition || "",
    synonyms: [...new Set(syn)].slice(0, 4),
    antonyms: [...new Set(ant)].slice(0, 3),
    examples: defs.map((d) => d.example).filter(Boolean).slice(0, 2),
    audio,
  };
}

async function enrichAI(term) {
  if (!USE_AI) return null;
  const res = await fetch("/api/enrich", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term }),
  });
  if (!res.ok) throw new Error("ai failed");
  return res.json(); // { pos, ipa, meaning, synonyms, antonyms, examples }
}

// Combine both sources: AI text preferred when available, dictionary fills gaps + audio.
export async function enrich(term) {
  const [ai, dict] = await Promise.all([
    enrichAI(term).catch(() => null),
    fetchDictionary(term).catch(() => null),
  ]);
  if (!ai && !dict) throw new Error("nothing found");
  const a = ai || {}, d = dict || {};
  return {
    pos: a.pos || d.pos || "",
    ipa: (a.ipa || d.ipa || "").replace(/^\/|\/$/g, ""),
    meaning: a.meaning || d.meaning || "",
    synonyms: a.synonyms?.length ? a.synonyms : (d.synonyms || []),
    antonyms: a.antonyms?.length ? a.antonyms : (d.antonyms || []),
    examples: a.examples?.length ? a.examples : (d.examples || []),
    audio: d.audio || "",
  };
}
