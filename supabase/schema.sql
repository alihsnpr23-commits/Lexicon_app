-- Lexicon database schema.
-- Run this in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

create extension if not exists "pgcrypto";

-- One row per word, owned by the signed-in user.
create table if not exists public.words (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  term          text not null,
  pos           text default '',
  ipa           text default '',
  meaning       text default '',
  synonyms      jsonb default '[]'::jsonb,
  antonyms      jsonb default '[]'::jsonb,
  examples      jsonb default '[]'::jsonb,
  audio         text default '',
  reps          int default 0,
  interval      int default 0,
  ease          numeric default 2.5,
  due           bigint default 0,         -- epoch ms of next review
  created_at_ms bigint default 0,         -- epoch ms when created
  last_reviewed bigint,                   -- epoch ms, nullable
  updated_at    timestamptz default now()
);

alter table public.words enable row level security;

create policy "words_select_own" on public.words for select using (auth.uid() = user_id);
create policy "words_insert_own" on public.words for insert with check (auth.uid() = user_id);
create policy "words_update_own" on public.words for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "words_delete_own" on public.words for delete using (auth.uid() = user_id);

-- Per-user app settings (e.g. pronunciation accent) stored as a small JSON blob.
create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table public.settings enable row level security;

create policy "settings_all_own" on public.settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
