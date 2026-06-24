# Lexicon

A personal IELTS vocabulary trainer: add words, auto-fill their meaning / synonyms /
antonyms / examples / pronunciation, review them on a spaced-repetition schedule, and
drill dictation and pronunciation. It runs as a normal web app, signs you in, and
**syncs your collection across every device**. No Claude connection required.

## What makes it "universal"

- Runs on its own URL — open it on any phone, tablet, or laptop.
- Installable (PWA): add it to a phone home screen; works offline for review.
- Your words live in **your** Supabase database, synced across devices via sign-in.
- Auto-fill and audio come from the free Dictionary API (no key, no Claude).
- AI auto-fill is optional and, if used, runs server-side so no key is ever exposed.

---

## Setup (about 15 minutes, all free tiers)

You need three free accounts: **Supabase** (database + login), **GitHub** (to hold the
code), and **Vercel** (to host it). Steps in order:

### 1. Create the database (Supabase)
1. Go to supabase.com, create a project (pick a strong database password, any region).
2. Open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`, and Run.
3. Open **Project Settings → API** and copy two values: the **Project URL** and the
   **anon public** key. You'll paste these into Vercel in step 3.
4. (Optional, simplest for a personal app) Open **Authentication → Providers → Email**
   and turn **off** "Confirm email" so you can sign in immediately without a confirmation
   link. Leave it on if you prefer email verification.

### 2. Put the code on GitHub
1. Create a new empty GitHub repository.
2. Upload this whole `lexicon-app` folder to it (drag-and-drop in the GitHub web UI works,
   or use `git`). Do **not** upload a `.env` file — keys go in Vercel, not the repo.

### 3. Deploy (Vercel)
1. Go to vercel.com, **Add New → Project**, and import your GitHub repo.
2. Framework preset: **Vite** (it should auto-detect). Build command `npm run build`,
   output directory `dist`.
3. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = your Project URL from step 1
   - `VITE_SUPABASE_ANON_KEY` = your anon public key from step 1
4. Click **Deploy**. You'll get a URL like `https://lexicon-xyz.vercel.app`.

Open that URL, create an account, and you're live. Sign in with the same account on your
phone and your words appear there too. On a phone, use the browser's "Add to Home Screen"
to install it.

### 4. (Optional) Richer AI auto-fill
The app works fully without this. If you want the higher-quality, IELTS-tuned entries:
1. In Vercel → Project → Settings → Environment Variables, add `ANTHROPIC_API_KEY` with
   your key from console.anthropic.com, and set `VITE_USE_AI` = `true`.
2. Redeploy. The `/api/enrich.js` function now serves AI entries; the key stays on the
   server and is never shipped to the browser. If anything fails, it silently falls back
   to the dictionary API.

---

## Run it locally (optional)
```
npm install
cp .env.example .env      # then fill in your Supabase URL + anon key
npm run dev
```
Without a `.env`, it still runs in **local single-device mode** (browser storage, no sync) —
handy for trying it before wiring Supabase.

## Move your existing words in
In the artifact version, open **Library → Export** to download a backup, then here open
**Library → Import** and select that file. (If you didn't export, just re-add them — or use
"Load 6 IELTS sample words" on the home screen to start.)

---

## Notes & limits
- **Sync model:** changes save locally first (instant, offline-friendly) and push to the
  cloud; failed writes queue and retry when you're back online. Devices pull the latest on
  open/refresh — there's no live push between two screens open at once (a future addition).
- **Pronunciation check** uses the browser's speech recognition: needs Chrome or Edge with
  internet and microphone permission. Everywhere else it falls back to listen-and-repeat.
- **Reminders:** the app shows what's due when you open it. True scheduled notifications are
  a later step (the service worker is in place to build on).

## Project map
```
src/lib/srs.js        spaced-repetition (SM-2), dates, sample words
src/lib/audio.js      pronunciation playback
src/lib/enrich.js     dictionary API (+ optional AI)
src/lib/supabase.js   Supabase client
src/lib/store.js      ALL storage/auth/sync — the only file that knows the backend
src/App.jsx           UI and screens
supabase/schema.sql   database tables + per-user security
api/enrich.js         optional server-side AI proxy
```
