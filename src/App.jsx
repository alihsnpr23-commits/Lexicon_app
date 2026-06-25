import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Plus, Volume2, ArrowLeft, Search, Pencil, Trash2, Sparkles, Check, X,
  ChevronRight, Wand2, Loader2, Mic, Ear, RotateCcw, LogOut, Download, Upload,
  Settings as Cog, Moon, Sun, ListPlus, Undo2, KeyRound,
} from "lucide-react";
import { cloudEnabled } from "./lib/supabase.js";
import * as store from "./lib/store.js";
import { speak, pronounce } from "./lib/audio.js";
import { enrich } from "./lib/enrich.js";
import { todayStart, uid, norm, shuffle, fmtDue, scheduleNext, blankWord, SAMPLES } from "./lib/srs.js";

const DEFAULTS = { accent: "en-GB", theme: "light", dict: { mode: "words", count: 10, slow: false }, pron: { count: 10 } };

export default function Lexicon() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!cloudEnabled);
  const [recovery, setRecovery] = useState(false);
  const [words, setWords] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState("home");
  const [settings, setSettings] = useState(DEFAULTS);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState(null);
  const [sync, setSync] = useState("idle");
  const toastTimer = useRef(null);

  useEffect(() => {
    if (!cloudEnabled) return;
    let unsub = () => {};
    (async () => {
      const u = await store.getSessionUser();
      store.setUser(u?.id || null); setUser(u); setAuthReady(true);
      unsub = store.onAuth((nu, event) => {
        store.setUser(nu?.id || null); setUser(nu);
        if (event === "PASSWORD_RECOVERY") setRecovery(true);
      });
    })();
    return () => unsub();
  }, []);

  useEffect(() => store.onSyncStatus(setSync), []);

  useEffect(() => {
    if (!authReady) return;
    if (cloudEnabled && !user) { setLoaded(true); return; }
    (async () => {
      setLoaded(false);
      const [w, s] = await Promise.all([store.loadWords(), store.loadSettings()]);
      setWords(w);
      setSettings({ ...DEFAULTS, ...s, dict: { ...DEFAULTS.dict, ...(s.dict || {}) }, pron: { ...DEFAULTS.pron, ...(s.pron || {}) } });
      setLoaded(true);
    })();
  }, [authReady, user]);

  useEffect(() => { document.body.className = settings.theme === "dark" ? "theme-dark" : ""; }, [settings.theme]);

  const dueWords = words.filter((w) => w.due <= todayStart());
  const newCount = words.filter((w) => w.reps === 0).length;
  const patchSettings = (p) => { const next = { ...settings, ...p }; setSettings(next); store.saveSettings(next); };

  const showToast = (message, actionLabel, onAction) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, actionLabel, onAction });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  const saveWordState = (word, next) => { setWords(next); store.saveWord(word, next); };
  const onSave = (w, opts = {}) => {
    const exists = words.some((x) => x.id === w.id);
    const next = exists ? words.map((x) => (x.id === w.id ? w : x)) : [...words, w];
    saveWordState(w, next);
    if (opts.another) { setEditing(blankWord()); setView("add"); }
    else { setEditing(null); setView("library"); }
  };
  const onDelete = (id) => {
    const word = words.find((w) => w.id === id);
    const next = words.filter((w) => w.id !== id);
    setWords(next); store.deleteWord(id, next);
    showToast(`Deleted “${word?.term || "word"}”`, "Undo", () => {
      const restored = [...next, word].sort((a, b) => a.createdAt - b.createdAt);
      setWords(restored); store.saveWord(word, restored); setToast(null);
    });
  };
  const onGrade = (w, g) => { const u = scheduleNext(w, g); const next = words.map((x) => (x.id === w.id ? u : x)); saveWordState(u, next); };
  const loadSamples = () => { const fresh = SAMPLES.map((s) => ({ ...s, id: uid() })); const next = [...words, ...fresh]; setWords(next); fresh.forEach((w) => store.saveWord(w, next)); };
  const openAdd = () => { setEditing(blankWord()); setView("add"); };

  const bulkAdd = (newWords) => {
    const next = [...words, ...newWords];
    setWords(next); newWords.forEach((w) => store.saveWord(w, next));
    setView("library"); showToast(`Added ${newWords.length} word${newWords.length > 1 ? "s" : ""}`);
  };
  const importWords = (incoming) => {
    const byId = new Map(words.map((w) => [w.id, w]));
    incoming.forEach((w) => byId.set(w.id, { ...blankWord(), ...w }));
    const next = [...byId.values()];
    setWords(next); incoming.forEach((w) => store.saveWord(byId.get(w.id), next));
    showToast(`Imported ${incoming.length} words`);
  };

  if (cloudEnabled && recovery) return <UpdatePassword onDone={() => setRecovery(false)} />;
  if (cloudEnabled && authReady && !user) return <Auth />;

  return (
    <div className={"lex-root" + (settings.theme === "dark" ? " theme-dark" : "")}>
      <header className="lex-header">
        <div className="brand" role="button" tabIndex={0} onClick={() => setView("home")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setView("home"); }}>
          <span className="brand-mark">L</span><span className="brand-name">Lexicon</span>
        </div>
        <nav className="tabs">
          <button className={tab(view, ["home", "review", "dictation", "pronounce"])} onClick={() => setView("home")}>Home</button>
          <button className={tab(view, ["library", "bulk"])} onClick={() => setView("library")}>Library</button>
        </nav>
        <div className="header-right">
          {cloudEnabled && <SyncDot status={sync} />}
          <button className="add-btn" onClick={openAdd}><Plus size={16} /> Add word</button>
          <button className="icon-btn" title="Settings" onClick={() => setView("settings")}><Cog size={17} /></button>
        </div>
      </header>

      <main className="lex-main">
        {!loaded && <div className="loading">Loading your words…</div>}
        {loaded && view === "home" && (
          <Home words={words} due={dueWords} newCount={newCount} onReview={() => setView("review")} onDictation={() => setView("dictation")} onPronounce={() => setView("pronounce")} onAdd={openAdd} onLoadSamples={loadSamples} />
        )}
        {loaded && view === "review" && <Review queue={dueWords} accent={settings.accent} onGrade={onGrade} onExit={() => setView("home")} />}
        {loaded && view === "dictation" && <Dictation words={words} accent={settings.accent} prefs={settings.dict} onPrefs={(d) => patchSettings({ dict: d })} onExit={() => setView("home")} />}
        {loaded && view === "pronounce" && <Pronounce words={words} accent={settings.accent} prefs={settings.pron} onPrefs={(p) => patchSettings({ pron: p })} onExit={() => setView("home")} />}
        {loaded && view === "library" && (
          <Library words={words} accent={settings.accent} settings={settings} onEdit={(w) => { setEditing(w); setView("add"); }} onDelete={onDelete} onAdd={openAdd} onBulk={() => setView("bulk")} onImport={importWords} />
        )}
        {loaded && view === "bulk" && <BulkAdd existing={words} onDone={bulkAdd} onCancel={() => setView("library")} />}
        {loaded && view === "settings" && (
          <SettingsView user={user} settings={settings} words={words} onPatch={patchSettings} onImport={importWords} onExit={() => setView("home")} />
        )}
        {loaded && view === "add" && editing && (
          <AddEdit word={editing} existing={words} onSave={onSave} onBulk={() => setView("bulk")} onCancel={() => { setEditing(null); setView("library"); }} />
        )}
      </main>

      {!cloudEnabled && loaded && <div className="persist-note">Local mode — add your Supabase keys to sync across devices (see README).</div>}
      {toast && (
        <div className="toast"><span>{toast.message}</span>
          {toast.actionLabel && <button className="toast-action" onClick={toast.onAction}><Undo2 size={14} /> {toast.actionLabel}</button>}
        </div>
      )}
    </div>
  );
}
const tab = (view, names) => "tab" + (names.includes(view) ? " tab-active" : "");

function SyncDot({ status }) {
  const map = { saving: ["var(--gold)", "Saving…"], synced: ["var(--syn-tx)", "Synced"], queued: ["var(--ant-tx)", "Queued"], offline: ["var(--ant-tx)", "Offline"], idle: ["var(--faint)", "Synced"] };
  const [color, label] = map[status] || map.idle;
  return <span className="sync-dot" title={label}><span className="dot-c" style={{ background: color }} />{label}</span>;
}

function Auth() {
  const [mode, setMode] = useState("in");
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const submit = async () => {
    if (!email.trim()) return;
    if (mode !== "forgot" && !pw) return;
    setBusy(true); setMsg("");
    try {
      if (mode === "forgot") { const { error } = await store.resetPassword(email.trim()); setMsg(error ? error.message : "Check your email for a reset link."); }
      else { const { error } = mode === "in" ? await store.signIn(email.trim(), pw) : await store.signUp(email.trim(), pw);
        if (error) setMsg(error.message); else if (mode === "up") setMsg("Account created. If email confirmation is on, confirm then sign in."); }
    } catch (e) { setMsg(String(e?.message || e)); } finally { setBusy(false); }
  };
  return (
    <div className="lex-root"><div className="auth-wrap"><div className="auth-card">
      <div className="brand center"><span className="brand-mark">L</span><span className="brand-name">Lexicon</span></div>
      <p className="auth-sub">{mode === "in" ? "Sign in to sync across your devices." : mode === "up" ? "Create an account to get started." : "We'll email you a reset link."}</p>
      <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
      {mode !== "forgot" && (<label className="field"><span>Password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" onKeyDown={(e) => { if (e.key === "Enter") submit(); }} /></label>)}
      {msg && <p className="auth-msg">{msg}</p>}
      <button className="primary big" onClick={submit} disabled={busy || !email.trim() || (mode !== "forgot" && !pw)}>{busy ? <Loader2 size={16} className="spin" /> : null}{mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Send reset link"}</button>
      <div className="auth-links">
        <button className="link-btn" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(""); }}>{mode === "in" ? "Need an account? Sign up" : "Have an account? Sign in"}</button>
        {mode !== "forgot" && <button className="link-btn" onClick={() => { setMode("forgot"); setMsg(""); }}>Forgot password?</button>}
        {mode === "forgot" && <button className="link-btn" onClick={() => { setMode("in"); setMsg(""); }}>Back to sign in</button>}
      </div>
    </div></div></div>
  );
}

function UpdatePassword({ onDone }) {
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const submit = async () => {
    if (pw.length < 6) { setMsg("Use at least 6 characters."); return; }
    setBusy(true); setMsg("");
    try { const { error } = await store.updatePassword(pw); if (error) setMsg(error.message); else { setMsg("Password updated."); setTimeout(onDone, 800); } }
    catch (e) { setMsg(String(e?.message || e)); } finally { setBusy(false); }
  };
  return (
    <div className="lex-root"><div className="auth-wrap"><div className="auth-card">
      <div className="brand center"><span className="brand-mark">L</span><span className="brand-name">Lexicon</span></div>
      <p className="auth-sub">Set a new password.</p>
      <label className="field"><span>New password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" onKeyDown={(e) => { if (e.key === "Enter") submit(); }} /></label>
      {msg && <p className="auth-msg">{msg}</p>}
      <button className="primary big" onClick={submit} disabled={busy || !pw}>{busy ? <Loader2 size={16} className="spin" /> : null}Update password</button>
    </div></div></div>
  );
}

function Home({ words, due, newCount, onReview, onDictation, onPronounce, onAdd, onLoadSamples }) {
  if (words.length === 0) {
    return (
      <div className="empty">
        <h1 className="empty-title">Start your collection</h1>
        <p className="empty-sub">Add a word and it joins your review queue today. Lexicon brings it back just before you'd forget it.</p>
        <div className="empty-actions"><button className="primary" onClick={onAdd}><Plus size={18} /> Add your first word</button><button className="ghost" onClick={onLoadSamples}><Sparkles size={16} /> Load 6 IELTS sample words</button></div>
      </div>
    );
  }
  return (
    <div className="home">
      <div className="hero">
        <p className="hero-eyebrow">Today</p>
        <div className="hero-number">{due.length}</div>
        <p className="hero-label">{due.length === 1 ? "word to review" : "words to review"}</p>
        {due.length > 0 ? <button className="primary big" onClick={onReview}>Start review <ChevronRight size={18} /></button> : <p className="all-clear"><Check size={16} /> All caught up. Add more words or just practise below.</p>}
      </div>
      <div><p className="section-label">Practise</p><div className="mode-grid">
        <button className="mode-card" onClick={onDictation}><span className="mode-ic"><Ear size={20} /></span><h3>Dictation</h3><p>Hear it, then spell it.</p></button>
        <button className="mode-card" onClick={onPronounce}><span className="mode-ic"><Mic size={20} /></span><h3>Pronunciation</h3><p>Say it, then check it.</p></button>
      </div></div>
      <div className="stat-row"><Stat n={words.length} label="words total" /><Stat n={newCount} label="not yet learned" /><Stat n={words.filter((w) => w.reps >= 2).length} label="settling in" /></div>
    </div>
  );
}
const Stat = ({ n, label }) => (<div className="stat"><div className="stat-n">{n}</div><div className="stat-l">{label}</div></div>);

function Review({ queue, accent, onGrade, onExit }) {
  const [session, setSession] = useState(() => queue.map((w) => w.id));
  const [revealed, setRevealed] = useState(false);
  const startLen = useRef(session.length);
  const current = queue.find((w) => w.id === session[0]) || null;
  const grade = useCallback((g) => { if (!current) return; onGrade(current, g); setRevealed(false); setSession((s) => { const [, ...rest] = s; return g < 3 ? [...rest, current.id] : rest; }); }, [current, onGrade]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") return onExit();
      if (!revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); setRevealed(true); return; }
      if (revealed) { if (e.key === "1") grade(2); if (e.key === "2") grade(3); if (e.key === "3") grade(4); if (e.key === "4") grade(5); }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [revealed, grade, onExit]);
  if (!current) return (<div className="review-done"><div className="done-check"><Check size={28} /></div><h2>Session complete</h2><p>You reviewed everything due today. Nicely done.</p><button className="primary" onClick={onExit}>Back to home</button></div>);
  const done = startLen.current - session.length;
  return (
    <div className="review">
      <div className="review-top"><button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Exit</button><div className="progress"><div className="progress-bar" style={{ width: `${(done / startLen.current) * 100}%` }} /></div><span className="progress-count">{done}/{startLen.current}</span></div>
      <div className="flashcard">
        <div className="fc-front"><button className="speak big" onClick={() => pronounce(current, accent)} title="Pronounce"><Volume2 size={20} /></button><h2 className="fc-term">{current.term}</h2>{current.ipa && <p className="fc-ipa">/{current.ipa}/</p>}</div>
        {!revealed ? <button className="reveal" onClick={() => setRevealed(true)}>Show entry <span className="kbd">space</span></button> : <div className="fc-body"><Entry word={current} /></div>}
      </div>
      {revealed && (<div className="grades"><GradeBtn cls="g-again" k="1" label="Again" onClick={() => grade(2)} /><GradeBtn cls="g-hard" k="2" label="Hard" onClick={() => grade(3)} /><GradeBtn cls="g-good" k="3" label="Good" onClick={() => grade(4)} /><GradeBtn cls="g-easy" k="4" label="Easy" onClick={() => grade(5)} /></div>)}
    </div>
  );
}
const GradeBtn = ({ cls, k, label, onClick }) => (<button className={"grade " + cls} onClick={onClick}><span className="g-label">{label}</span><span className="kbd">{k}</span></button>);

function Dictation({ words, accent, prefs, onPrefs, onExit }) {
  const [phase, setPhase] = useState("setup");
  const [mode, setMode] = useState(prefs.mode); const [count, setCount] = useState(prefs.count); const [slow, setSlow] = useState(prefs.slow);
  const [queue, setQueue] = useState([]); const [i, setI] = useState(0);
  const [input, setInput] = useState(""); const [checked, setChecked] = useState(false);
  const [score, setScore] = useState({ c: 0, t: 0 }); const inputRef = useRef(null);
  const sentencePool = words.flatMap((w) => (w.examples || []).map((ex) => ({ word: w, text: ex })));
  const available = mode === "words" ? words.filter((w) => w.term).length : sentencePool.length;
  const rate = slow ? 0.7 : mode === "sentences" ? 0.85 : 0.95;
  const start = () => {
    onPrefs({ mode, count, slow });
    const pool = mode === "words" ? shuffle(words.filter((w) => w.term)).map((w) => ({ word: w, text: w.term })) : shuffle(sentencePool);
    const q = count === Infinity ? pool : pool.slice(0, count);
    setQueue(q); setI(0); setInput(""); setChecked(false); setScore({ c: 0, t: 0 }); setPhase("drill");
  };
  const current = queue[i];
  const play = useCallback(() => { if (!current) return; if (mode === "words") pronounce(current.word, accent, rate); else speak(current.text, accent, rate); }, [current, mode, accent, rate]);
  useEffect(() => { if (phase === "drill" && current) { const t = setTimeout(play, 250); inputRef.current?.focus(); return () => clearTimeout(t); } }, [phase, i, current, play]);
  const isCorrect = checked && norm(input) === norm(current?.text);
  const check = () => { if (!input.trim() || checked) return; setChecked(true); setScore((s) => ({ c: s.c + (norm(input) === norm(current.text) ? 1 : 0), t: s.t + 1 })); };
  const next = () => { if (i + 1 >= queue.length) { setPhase("done"); return; } setI(i + 1); setInput(""); setChecked(false); };
  if (phase === "setup") {
    const noSentences = sentencePool.length === 0; const countOpts = [5, 10, 20].filter((n) => n < available);
    return (
      <div className="drill">
        <button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Home</button>
        <h2 className="drill-title">Dictation</h2>
        <p className="drill-sub">Hear an item read aloud — type exactly what you hear. Shuffled each round; spelling counts.</p>
        <div className="setup-block"><p className="setup-label">What to dictate</p><div className="seg"><button className={"seg-btn" + (mode === "words" ? " on" : "")} onClick={() => setMode("words")}>Words</button><button className={"seg-btn" + (mode === "sentences" ? " on" : "")} onClick={() => setMode("sentences")} disabled={noSentences}>Sentences{noSentences ? " (none yet)" : ""}</button></div></div>
        <div className="setup-block"><p className="setup-label">How many <span className="setup-aside">{available} available</span></p><div className="seg">{countOpts.map((n) => <button key={n} className={"seg-btn" + (count === n ? " on" : "")} onClick={() => setCount(n)}>{n}</button>)}<button className={"seg-btn" + (count === Infinity || countOpts.length === 0 ? " on" : "")} onClick={() => setCount(Infinity)}>All</button></div></div>
        <div className="setup-block"><p className="setup-label">Speed</p><div className="seg"><button className={"seg-btn" + (!slow ? " on" : "")} onClick={() => setSlow(false)}>Normal</button><button className={"seg-btn" + (slow ? " on" : "")} onClick={() => setSlow(true)}>Slow</button></div></div>
        <button className="primary big" onClick={start} disabled={available === 0}>Start dictation <ChevronRight size={18} /></button>
      </div>
    );
  }
  if (phase === "done") return (<div className="review-done"><div className="done-check"><Check size={28} /></div><h2>Dictation complete</h2><p>{score.c} of {score.t} spelled correctly.</p><div className="done-actions"><button className="ghost" onClick={() => setPhase("setup")}>Again</button><button className="primary" onClick={onExit}>Home</button></div></div>);
  return (
    <div className="drill">
      <div className="review-top"><button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Exit</button><div className="progress"><div className="progress-bar" style={{ width: `${(i / queue.length) * 100}%` }} /></div><span className="progress-count">{i + 1}/{queue.length}</span></div>
      <div className="flashcard">
        <div className="replay-row"><button className="replay" onClick={play}><Volume2 size={18} /> Play again</button><button className="replay subtle" onClick={() => (mode === "words" ? pronounce(current.word, accent, 0.6) : speak(current.text, accent, 0.6))}><RotateCcw size={16} /> Slower</button></div>
        {mode === "sentences" ? <textarea ref={inputRef} className="dict-area" value={input} onChange={(e) => setInput(e.target.value)} rows={3} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (checked ? next() : check()); }} placeholder="Type the sentence you hear…" disabled={checked} /> : <input ref={inputRef} className="dict-input" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") (checked ? next() : check()); }} placeholder="Type the word…" disabled={checked} />}
        {checked && <div className={"result " + (isCorrect ? "ok" : "no")}>{isCorrect ? <><Check size={16} /> Correct</> : <><X size={16} /> The answer was: <strong>{current.text}</strong></>}</div>}
      </div>
      {!checked ? <button className="primary big" onClick={check} disabled={!input.trim()}>Check</button> : <button className="primary big" onClick={next}>{i + 1 >= queue.length ? "Finish" : "Next"} <ChevronRight size={18} /></button>}
    </div>
  );
}

function Pronounce({ words, accent, prefs, onPrefs, onExit }) {
  const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const supported = !!SR;
  const [phase, setPhase] = useState("intro"); const [method, setMethod] = useState("mic"); const [count, setCount] = useState(prefs.count);
  const [queue, setQueue] = useState([]); const [i, setI] = useState(0); const [status, setStatus] = useState("idle");
  const [heard, setHeard] = useState(""); const [correct, setCorrect] = useState(null); const [score, setScore] = useState({ c: 0, t: 0 }); const [micErr, setMicErr] = useState("");
  const current = queue[i]; const available = words.filter((w) => w.term).length;
  const begin = (chosen) => {
    onPrefs({ count });
    const pool = shuffle(words.filter((w) => w.term));
    setQueue(count === Infinity ? pool : pool.slice(0, count));
    setMethod(chosen); setI(0); setStatus("idle"); setHeard(""); setCorrect(null); setScore({ c: 0, t: 0 }); setPhase("drill");
  };
  const enableMic = async () => {
    setMicErr("");
    if (!supported) { setMicErr("This browser has no speech recognition. Try Chrome or Edge, or use Listen & repeat."); return; }
    try { if (navigator.mediaDevices?.getUserMedia) { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); } begin("mic"); }
    catch (err) { setMicErr(err?.name === "NotAllowedError" ? "Microphone permission was blocked. Allow it, or use Listen & repeat." : "Couldn't reach the microphone. Use Listen & repeat instead."); }
  };
  useEffect(() => { if (phase === "drill" && current) { const t = setTimeout(() => pronounce(current, accent), 250); return () => clearTimeout(t); } }, [phase, i, current, accent]);
  const listen = () => {
    if (!supported || !current || status === "listening") return;
    const rec = new SR(); rec.lang = accent || "en-GB"; rec.interimResults = false; rec.maxAlternatives = 3;
    rec.onresult = (e) => { const alts = Array.from(e.results[0]).map((r) => r.transcript); const ok = alts.some((a) => norm(a) === norm(current.term) || norm(a).split(" ").includes(norm(current.term))); setHeard(alts[0] || ""); setCorrect(ok); setStatus("result"); setScore((s) => ({ c: s.c + (ok ? 1 : 0), t: s.t + 1 })); };
    rec.onerror = (e) => { setHeard(e?.error === "no-speech" ? "Didn't hear anything — tap and try again." : e?.error === "not-allowed" ? "Mic permission blocked. Switch to Listen & repeat." : "Mic trouble — try again."); setCorrect(false); setStatus("result"); };
    rec.onend = () => setStatus((st) => (st === "listening" ? "idle" : st));
    setHeard(""); setCorrect(null); setStatus("listening"); try { rec.start(); } catch (_) { setStatus("idle"); }
  };
  const advance = () => { if (i + 1 >= queue.length) { setPhase("done"); return; } setI(i + 1); setStatus("idle"); setHeard(""); setCorrect(null); };
  const selfRate = (ok) => { setScore((s) => ({ c: s.c + (ok ? 1 : 0), t: s.t + 1 })); advance(); };
  if (available === 0) return (<div className="drill"><button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Home</button><p className="drill-sub">Add some words first, then come back to practise saying them.</p></div>);
  if (phase === "intro") {
    const countOpts = [5, 10, 20].filter((n) => n < available);
    return (
      <div className="drill">
        <button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Home</button>
        <h2 className="drill-title">Pronunciation</h2>
        <p className="drill-sub">Hear each word, then say it. With the microphone on, the app checks what it heard; otherwise listen, repeat, and rate yourself.</p>
        <div className="setup-block"><p className="setup-label">How many <span className="setup-aside">{available} available</span></p><div className="seg">{countOpts.map((n) => <button key={n} className={"seg-btn" + (count === n ? " on" : "")} onClick={() => setCount(n)}>{n}</button>)}<button className={"seg-btn" + (count === Infinity || countOpts.length === 0 ? " on" : "")} onClick={() => setCount(Infinity)}>All</button></div></div>
        {micErr && <p className="ae-err">{micErr}</p>}
        <div className="intro-actions"><button className="primary big" onClick={enableMic}><Mic size={18} /> Turn on microphone</button><button className="ghost" onClick={() => begin("self")}>Listen &amp; repeat instead</button></div>
        {!supported && <p className="mic-hint">Live speech-checking needs Chrome or Edge with internet. Listen &amp; repeat works anywhere.</p>}
      </div>
    );
  }
  if (phase === "done") return (<div className="review-done"><div className="done-check"><Check size={28} /></div><h2>Pronunciation done</h2><p>{method === "mic" ? `${score.c} of ${score.t} sounded right.` : `You practised ${score.t} words.`}</p><div className="done-actions"><button className="ghost" onClick={() => setPhase("intro")}>Again</button><button className="primary" onClick={onExit}>Home</button></div></div>);
  return (
    <div className="drill">
      <div className="review-top"><button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Exit</button><div className="progress"><div className="progress-bar" style={{ width: `${(i / queue.length) * 100}%` }} /></div><span className="progress-count">{i + 1}/{queue.length}</span></div>
      <div className="flashcard">
        <button className="speak big" onClick={() => pronounce(current, accent)} title="Hear it"><Volume2 size={20} /></button>
        <h2 className="fc-term">{current.term}</h2>{current.ipa && <p className="fc-ipa">/{current.ipa}/</p>}
        {method === "mic" ? (<>
          <button className={"mic-btn" + (status === "listening" ? " live" : "")} onClick={listen} disabled={status === "listening"}><Mic size={22} /></button>
          <p className="mic-hint">{status === "listening" ? "Listening… say the word" : status === "idle" ? "Tap the mic and say it" : ""}</p>
          {status === "result" && <div className={"result " + (correct ? "ok" : "no")}>{correct ? <><Check size={16} /> Sounds right</> : <><X size={16} /> {heard.includes("again") || heard.includes("blocked") || heard.includes("trouble") ? heard : `Heard: “${heard}”`}</>}</div>}
        </>) : <p className="mic-hint" style={{ marginTop: 20 }}>Listen, then say it aloud and rate yourself.</p>}
      </div>
      {method === "mic" ? (status === "result" ? <button className="primary big" onClick={advance}>{i + 1 >= queue.length ? "Finish" : "Next word"} <ChevronRight size={18} /></button> : <button className="ghost" onClick={advance}>Skip</button>) : (<div className="grades two"><button className="grade g-again" onClick={() => selfRate(false)}>Practise again</button><button className="grade g-good" onClick={() => selfRate(true)}>Got it</button></div>)}
    </div>
  );
}

function Entry({ word }) {
  return (
    <div className="entry">
      {word.pos && <span className="pos">{word.pos}</span>}
      {word.meaning && <p className="meaning">{word.meaning}</p>}
      {word.parts?.length > 0 && (<div className="parts"><span className="rel-tag">parts</span><span className="parts-line">{word.parts.map((p, i) => (<span key={i} className="morph"><span className="morph-seg">{p.seg}</span>{p.gloss && <span className="morph-gloss">{p.gloss}</span>}</span>))}</span></div>)}
      {word.synonyms?.length > 0 && (<div className="rel"><span className="rel-tag">syn</span>{word.synonyms.map((s, i) => <span key={i} className="pill pill-syn">{s}</span>)}</div>)}
      {word.antonyms?.length > 0 && (<div className="rel"><span className="rel-tag">ant</span>{word.antonyms.map((s, i) => <span key={i} className="pill pill-ant">{s}</span>)}</div>)}
      {word.examples?.length > 0 && (<ul className="examples">{word.examples.map((e, i) => <li key={i}>{e}</li>)}</ul>)}
    </div>
  );
}

function Library({ words, accent, settings, onEdit, onDelete, onAdd, onBulk, onImport }) {
  const [q, setQ] = useState(""); const [openId, setOpenId] = useState(null); const [sort, setSort] = useState("due");
  const fileRef = useRef(null);
  const doImport = async (e) => { const file = e.target.files?.[0]; if (!file) return; try { onImport(store.parseImport(await file.text())); } catch (err) { alert("Couldn't import: " + (err?.message || err)); } finally { e.target.value = ""; } };
  if (words.length === 0) return (<div className="empty small"><p className="empty-sub">No words yet.</p><div className="empty-actions"><button className="primary" onClick={onAdd}><Plus size={18} /> Add a word</button><button className="ghost" onClick={onBulk}><ListPlus size={16} /> Paste a list</button></div></div>);
  const sorters = { due: (a, b) => a.due - b.due, recent: (a, b) => b.createdAt - a.createdAt, az: (a, b) => a.term.localeCompare(b.term) };
  const filtered = words.filter((w) => (w.term + " " + w.meaning).toLowerCase().includes(q.toLowerCase())).sort(sorters[sort]);
  return (
    <div className="library">
      <div className="lib-search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your words" /></div>
      <div className="lib-bar">
        <div className="seg small"><button className={"seg-btn" + (sort === "due" ? " on" : "")} onClick={() => setSort("due")}>Due</button><button className={"seg-btn" + (sort === "recent" ? " on" : "")} onClick={() => setSort("recent")}>Recent</button><button className={"seg-btn" + (sort === "az" ? " on" : "")} onClick={() => setSort("az")}>A–Z</button></div>
        <div className="lib-data">
          <button className="mini" onClick={onBulk}><ListPlus size={15} /> Bulk</button>
          <button className="mini" onClick={() => store.exportData(words, settings)}><Download size={15} /> Export</button>
          <button className="mini" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import</button>
          <input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }} onChange={doImport} />
        </div>
      </div>
      {filtered.length === 0 ? <p className="lib-empty">No words match “{q}”.</p> : (<div className="lib-list">{filtered.map((w) => {
        const open = openId === w.id;
        return (
          <div key={w.id} className={"lib-item" + (open ? " open" : "")}>
            <div className="lib-head" role="button" tabIndex={0} onClick={() => setOpenId(open ? null : w.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenId(open ? null : w.id); } }}>
              <div className="lib-head-main"><h3 className="lib-term">{w.term}</h3>{w.ipa && <span className="lib-ipa">/{w.ipa}/</span>}</div>
              <span className={"due-chip" + (w.due <= todayStart() ? " due-now" : "")}>{fmtDue(w.due)}</span>
            </div>
            {open && (<div className="lib-detail"><Entry word={w} /><div className="lib-actions"><button className="mini" onClick={() => pronounce(w, accent)}><Volume2 size={15} /> Say it</button><button className="mini" onClick={() => onEdit(w)}><Pencil size={15} /> Edit</button><button className="mini danger" onClick={() => onDelete(w.id)}><Trash2 size={15} /> Delete</button></div></div>)}
          </div>
        );
      })}</div>)}
    </div>
  );
}

function BulkAdd({ existing, onDone, onCancel }) {
  const [text, setText] = useState(""); const [running, setRunning] = useState(false); const [progress, setProgress] = useState({ done: 0, total: 0 });
  const existingTerms = new Set(existing.map((w) => norm(w.term)));
  const run = async () => {
    const terms = [...new Set(text.split("\n").map((t) => t.trim()).filter(Boolean))].filter((t) => !existingTerms.has(norm(t)));
    if (!terms.length) { alert("No new words to add (they may already be in your library)."); return; }
    setRunning(true); setProgress({ done: 0, total: terms.length });
    const made = [];
    for (let i = 0; i < terms.length; i++) {
      const w = { ...blankWord(), term: terms[i] };
      try { const d = await enrich(terms[i]); Object.assign(w, { pos: d.pos, ipa: d.ipa, meaning: d.meaning, synonyms: d.synonyms, antonyms: d.antonyms, examples: d.examples, parts: d.parts, audio: d.audio }); } catch (_) {}
      made.push(w); setProgress({ done: i + 1, total: terms.length });
    }
    setRunning(false); onDone(made);
  };
  return (
    <div className="addedit">
      <button className="link-back" onClick={onCancel}><ArrowLeft size={16} /> Back</button>
      <h2 className="ae-title">Add several at once</h2>
      <p className="ae-hint">Paste words, one per line. Each is auto-filled and added; duplicates are skipped.</p>
      <textarea className="bulk-area" value={text} onChange={(e) => setText(e.target.value)} rows={10} disabled={running} placeholder={"mitigate\nubiquitous\nscrutinise\nplausible"} />
      {running && (<div className="bulk-progress"><div className="progress"><div className="progress-bar" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div><span>{progress.done}/{progress.total} — filling entries…</span></div>)}
      <div className="ae-buttons"><button className="ghost" onClick={onCancel} disabled={running}><X size={16} /> Cancel</button><button className="primary" onClick={run} disabled={running || !text.trim()}>{running ? <Loader2 size={16} className="spin" /> : <ListPlus size={16} />} Add words</button></div>
    </div>
  );
}

function SettingsView({ user, settings, words, onPatch, onImport, onExit }) {
  const fileRef = useRef(null); const [pwMsg, setPwMsg] = useState("");
  const doImport = async (e) => { const file = e.target.files?.[0]; if (!file) return; try { onImport(store.parseImport(await file.text())); } catch (err) { alert("Couldn't import: " + (err?.message || err)); } finally { e.target.value = ""; } };
  const changePassword = async () => { if (user?.email) { const { error } = await store.resetPassword(user.email); setPwMsg(error ? error.message : "Reset link sent to your email."); } };
  return (
    <div className="settings">
      <button className="link-back" onClick={onExit}><ArrowLeft size={16} /> Home</button>
      <h2 className="ae-title">Settings</h2>
      <div className="set-block"><p className="set-label">Appearance</p>
        <div className="set-row"><span>Theme</span><div className="seg small"><button className={"seg-btn" + (settings.theme === "light" ? " on" : "")} onClick={() => onPatch({ theme: "light" })}><Sun size={14} /> Light</button><button className={"seg-btn" + (settings.theme === "dark" ? " on" : "")} onClick={() => onPatch({ theme: "dark" })}><Moon size={14} /> Dark</button></div></div>
        <div className="set-row"><span>Pronunciation accent</span><div className="seg small"><button className={"seg-btn" + (settings.accent === "en-GB" ? " on" : "")} onClick={() => onPatch({ accent: "en-GB" })}>🇬🇧 GB</button><button className={"seg-btn" + (settings.accent === "en-US" ? " on" : "")} onClick={() => onPatch({ accent: "en-US" })}>🇺🇸 US</button></div></div>
      </div>
      <div className="set-block"><p className="set-label">Your data</p>
        <div className="set-row"><span>{words.length} words in your collection</span><div className="lib-data"><button className="mini" onClick={() => store.exportData(words, settings)}><Download size={15} /> Export</button><button className="mini" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import</button><input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }} onChange={doImport} /></div></div>
      </div>
      {cloudEnabled && user && (
        <div className="set-block"><p className="set-label">Account</p>
          <div className="set-row"><span>{user.email}</span><div className="lib-data"><button className="mini" onClick={changePassword}><KeyRound size={15} /> Change password</button><button className="mini danger" onClick={() => store.signOut()}><LogOut size={15} /> Sign out</button></div></div>
          {pwMsg && <p className="set-msg">{pwMsg}</p>}
        </div>
      )}
    </div>
  );
}

function AddEdit({ word, existing, onSave, onBulk, onCancel }) {
  const [f, setF] = useState({
    ...word,
    synonyms: (word.synonyms || []).join(", "),
    antonyms: (word.antonyms || []).join(", "),
    examples: (word.examples || []).join("\n"),
    parts: (word.parts || []).map((p) => (p.gloss ? `${p.seg} = ${p.gloss}` : p.seg)).join("\n"),
  });
  const [loading, setLoading] = useState(false); const [err, setErr] = useState(""); const [dupAck, setDupAck] = useState(false);
  const isEdit = word.term !== "";
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (k === "term") setDupAck(false); };
  const duplicate = !isEdit && existing.some((w) => norm(w.term) === norm(f.term) && f.term.trim());
  const autofill = async () => {
    const term = f.term.trim(); if (!term || loading) return;
    setLoading(true); setErr("");
    try {
      const d = await enrich(term);
      setF((prev) => ({
        ...prev,
        pos: d.pos || prev.pos, ipa: (d.ipa || prev.ipa).replace(/^\/|\/$/g, ""), meaning: d.meaning || prev.meaning,
        synonyms: d.synonyms?.length ? d.synonyms.join(", ") : prev.synonyms,
        antonyms: d.antonyms?.length ? d.antonyms.join(", ") : prev.antonyms,
        examples: d.examples?.length ? d.examples.join("\n") : prev.examples,
        parts: d.parts?.length ? d.parts.map((p) => (p.gloss ? `${p.seg} = ${p.gloss}` : p.seg)).join("\n") : prev.parts,
        audio: d.audio || prev.audio || "",
      }));
    } catch (_) { setErr("Couldn't find that one. Fill it in by hand, or try Auto-fill again."); } finally { setLoading(false); }
  };
  const build = () => ({
    ...word, term: f.term.trim(), pos: f.pos.trim(), ipa: f.ipa.trim().replace(/^\/|\/$/g, ""),
    meaning: f.meaning.trim(), audio: f.audio || "",
    synonyms: f.synonyms.split(",").map((s) => s.trim()).filter(Boolean),
    antonyms: f.antonyms.split(",").map((s) => s.trim()).filter(Boolean),
    examples: f.examples.split("\n").map((s) => s.trim()).filter(Boolean),
    parts: f.parts.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [seg, ...g] = l.split("="); return { seg: seg.trim(), gloss: g.join("=").trim() }; }),
  });
  const save = (another) => { if (!f.term.trim()) return; if (duplicate && !dupAck) { setDupAck(true); return; } onSave(build(), { another }); };
  return (
    <div className="addedit">
      <button className="link-back" onClick={onCancel}><ArrowLeft size={16} /> Back</button>
      <h2 className="ae-title">{isEdit ? "Edit word" : "Add a word"}</h2>
      <p className="ae-hint">Type a word and tap Auto-fill to complete the entry — then edit anything before saving. <button className="inline-link" onClick={onBulk}>Add several at once</button></p>
      <label className="field"><span>Word</span><div className="word-row"><input className="big-input" value={f.term} onChange={set("term")} placeholder="e.g. mitigate" autoFocus onKeyDown={(e) => { if (e.key === "Enter") autofill(); }} /><button className="autofill" onClick={autofill} disabled={!f.term.trim() || loading}>{loading ? <Loader2 size={16} className="spin" /> : <Wand2 size={16} />}{loading ? "Filling…" : "Auto-fill"}</button></div></label>
      {err && <p className="ae-err">{err}</p>}
      {duplicate && <p className="ae-warn">“{f.term.trim()}” is already in your library. {dupAck ? "Press the button again to add it anyway." : "Saving will add a second copy."}</p>}
      <div className="field-row"><label className="field"><span>Part of speech</span><input value={f.pos} onChange={set("pos")} placeholder="verb" /></label><label className="field"><span>Pronunciation (IPA)</span><input value={f.ipa} onChange={set("ipa")} placeholder="ˈmɪtɪɡeɪt" /></label></div>
      <label className="field"><span>Meaning</span><textarea value={f.meaning} onChange={set("meaning")} rows={2} placeholder="A short, clear definition." /></label>
      <label className="field"><span>Word parts <em>(one per line, format: seg = meaning)</em></span><textarea value={f.parts} onChange={set("parts")} rows={3} placeholder={"ubiquit = everywhere\nous = forms adjectives"} /></label>
      <label className="field"><span>Synonyms <em>(comma separated)</em></span><input value={f.synonyms} onChange={set("synonyms")} placeholder="alleviate, lessen, reduce" /></label>
      <label className="field"><span>Antonyms <em>(comma separated)</em></span><input value={f.antonyms} onChange={set("antonyms")} placeholder="aggravate, worsen" /></label>
      <label className="field"><span>Examples <em>(one per line)</em></span><textarea value={f.examples} onChange={set("examples")} rows={3} placeholder={"Planting trees can mitigate climate change."} /></label>
      <div className="ae-buttons"><button className="ghost" onClick={onCancel}><X size={16} /> Cancel</button>{!isEdit && <button className="ghost" onClick={() => save(true)} disabled={!f.term.trim()}><Plus size={16} /> Save & add another</button>}<button className="primary" onClick={() => save(false)} disabled={!f.term.trim()}><Check size={16} /> {isEdit ? "Save changes" : "Add to collection"}</button></div>
    </div>
  );
}
