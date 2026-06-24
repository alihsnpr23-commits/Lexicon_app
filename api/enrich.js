// OPTIONAL richer auto-fill. Deploy on Vercel (file lives at /api/enrich).
// Set an ANTHROPIC_API_KEY environment variable in your Vercel project, and set
// VITE_USE_AI=true. If you skip all of this, the app still works fully on the free
// dictionary API — this function is only for higher-quality, IELTS-tuned entries.

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: "No ANTHROPIC_API_KEY set" });

  const term = (req.body && req.body.term ? String(req.body.term) : "").trim();
  if (!term) return res.status(400).json({ error: "Missing term" });

  const prompt =
    `You are a precise English lexicographer helping an advanced IELTS learner. ` +
    `For the word or phrase "${term}", return a single JSON object with these exact keys:\n` +
    `- "pos": part of speech; if several, the most common one.\n` +
    `- "ipa": British English IPA, no surrounding slashes.\n` +
    `- "meaning": one concise, clear definition sentence.\n` +
    `- "synonyms": array of 3-4 short synonyms.\n` +
    `- "antonyms": array of 2-3 antonyms (empty array if none).\n` +
    `- "examples": array of exactly 2 example sentences; make the second suitable for academic IELTS writing.\n` +
    `Use British spelling. Respond with ONLY the raw JSON object — no markdown, no commentary.`;

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!r.ok) return res.status(502).json({ error: "Anthropic error " + r.status });
    const data = await r.json();
    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    const json = JSON.parse(text.replace(/```json/gi, "").replace(/```/g, "").trim());
    return res.status(200).json(json);
  } catch (e) {
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
