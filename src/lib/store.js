// The single place that knows about storage. The UI never talks to Supabase or
// localStorage directly — it calls these functions. Swapping backends later means
// editing only this file.
//
// Strategy: optimistic local cache (instant + offline-capable) + best-effort cloud
// writes. Failed writes go to an outbox and retry on next load / when back online.

import { supabase, cloudEnabled } from "./supabase.js";

const LS = { words: "lexicon:words:cache", settings: "lexicon:settings:cache", outbox: "lexicon:outbox" };
const rd = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let currentUserId = null;
export function setUser(id) { currentUserId = id; }

const fromRow = (r) => ({
  id: r.id, term: r.term, pos: r.pos || "", ipa: r.ipa || "", meaning: r.meaning || "",
  synonyms: r.synonyms || [], antonyms: r.antonyms || [], examples: r.examples || [], audio: r.audio || "",
  reps: r.reps || 0, interval: r.interval || 0, ease: Number(r.ease) || 2.5,
  due: Number(r.due) || 0, createdAt: Number(r.created_at_ms) || Date.now(),
  lastReviewed: r.last_reviewed != null ? Number(r.last_reviewed) : null,
});
const toRow = (w) => ({
  id: w.id, user_id: currentUserId, term: w.term, pos: w.pos, ipa: w.ipa, meaning: w.meaning,
  synonyms: w.synonyms, antonyms: w.antonyms, examples: w.examples, audio: w.audio,
  reps: w.reps, interval: w.interval, ease: w.ease, due: w.due,
  created_at_ms: w.createdAt, last_reviewed: w.lastReviewed, updated_at: new Date().toISOString(),
});

/* ---------------- auth ---------------- */
export async function getSessionUser() {
  if (!cloudEnabled) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}
export function onAuth(cb) {
  if (!cloudEnabled) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_e, session) => cb(session?.user ?? null));
  return () => data.subscription.unsubscribe();
}
export const signUp = (email, password) => supabase.auth.signUp({ email, password });
export const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });
export const signOut = () => supabase.auth.signOut();

/* ---------------- outbox ---------------- */
const queue = () => rd(LS.outbox, []);
const enqueue = (op) => { const q = queue(); q.push(op); wr(LS.outbox, q); };
export async function flushOutbox() {
  if (!cloudEnabled) return;
  const q = queue(); if (!q.length) return;
  const remaining = [];
  for (const op of q) {
    try {
      if (op.type === "upsert") { const { error } = await supabase.from("words").upsert(op.row); if (error) throw error; }
      else if (op.type === "delete") { const { error } = await supabase.from("words").delete().eq("id", op.id); if (error) throw error; }
      else if (op.type === "settings") { const { error } = await supabase.from("settings").upsert(op.row); if (error) throw error; }
    } catch (_) { remaining.push(op); }
  }
  wr(LS.outbox, remaining);
}

/* ---------------- words ---------------- */
export async function loadWords() {
  if (!cloudEnabled) return rd(LS.words, []);
  await flushOutbox();
  try {
    const { data, error } = await supabase.from("words").select("*").order("created_at_ms", { ascending: true });
    if (error) throw error;
    const words = (data || []).map(fromRow);
    wr(LS.words, words);
    return words;
  } catch (_) {
    return rd(LS.words, []); // offline → serve cache
  }
}
export async function saveWord(word, allWords) {
  wr(LS.words, allWords);
  if (!cloudEnabled) return;
  const row = toRow(word);
  try { const { error } = await supabase.from("words").upsert(row); if (error) throw error; }
  catch (_) { enqueue({ type: "upsert", row }); }
}
export async function deleteWord(id, allWords) {
  wr(LS.words, allWords);
  if (!cloudEnabled) return;
  try { const { error } = await supabase.from("words").delete().eq("id", id); if (error) throw error; }
  catch (_) { enqueue({ type: "delete", id }); }
}

/* ---------------- settings ---------------- */
export async function loadSettings() {
  if (!cloudEnabled) return rd(LS.settings, {});
  try {
    const { data, error } = await supabase.from("settings").select("data").eq("user_id", currentUserId).maybeSingle();
    if (error) throw error;
    const s = data?.data || {};
    wr(LS.settings, s);
    return s;
  } catch (_) { return rd(LS.settings, {}); }
}
export async function saveSettings(s) {
  wr(LS.settings, s);
  if (!cloudEnabled) return;
  const row = { user_id: currentUserId, data: s, updated_at: new Date().toISOString() };
  try { const { error } = await supabase.from("settings").upsert(row); if (error) throw error; }
  catch (_) { enqueue({ type: "settings", row }); }
}

/* ---------------- export / import ---------------- */
export function exportData(words, settings) {
  const payload = { app: "lexicon", version: 1, exportedAt: Date.now(), words, settings };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "lexicon-backup.json"; a.click();
  URL.revokeObjectURL(url);
}
export function parseImport(text) {
  const obj = JSON.parse(text);
  if (!obj || !Array.isArray(obj.words)) throw new Error("Not a Lexicon backup file.");
  return obj.words;
}

// Retry queued writes whenever the network returns.
if (typeof window !== "undefined") window.addEventListener("online", () => { flushOutbox(); });
