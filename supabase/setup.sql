-- Lexicon database setup — SAFE TO RE-RUN.
-- Supabase dashboard: SQL Editor -> New query -> paste all of this -> Run.

create extension if not exists "pgcrypto";

create table if not exists public.words (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  term          text not null,
  pos           text default '',
  ipa           text default '',
  meaning       text default '',
  synonyms      jsonb default '[]'::jsonb,
  antonyms      jsonb default '[]'::jsonb,
  parts         jsonb default '[]'::jsonb,
  examples      jsonb default '[]'::jsonb,
  audio         text default '',
  reps          int default 0,
  interval      int default 0,
  ease          numeric default 2.5,
  due           bigint default 0,
  created_at_ms bigint default 0,
  last_reviewed bigint,
  updated_at    timestamptz default now()
);

create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table public.words enable row level security;
alter table public.settings enable row level security;

-- Recreate policies cleanly (drop first so this whole script can be re-run safely).
drop policy if exists "words_select_own" on public.words;
drop policy if exists "words_insert_own" on public.words;
drop policy if exists "words_update_own" on public.words;
drop policy if exists "words_delete_own" on public.words;
drop policy if exists "settings_all_own" on public.settings;

create policy "words_select_own" on public.words for select using (auth.uid() = user_id);
create policy "words_insert_own" on public.words for insert with check (auth.uid() = user_id);
create policy "words_update_own" on public.words for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "words_delete_own" on public.words for delete using (auth.uid() = user_id);
create policy "settings_all_own" on public.settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Verify: this should run without error and show the two tables.
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('words','settings');

-- If the words table already existed before parts was added:
alter table public.words add column if not exists parts jsonb default '[]'::jsonb;
