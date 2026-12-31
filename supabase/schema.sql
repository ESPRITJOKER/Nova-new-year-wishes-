-- ============================================================================
-- New Year 2027 Wish Hub — Supabase PostgreSQL schema, RLS, RPCs & Realtime
-- Safe to re-run (idempotent).
--
-- Security model:
--   * anon (public visitors) has INSERT-only table privileges, zero SELECT /
--     UPDATE / DELETE / TRUNCATE privileges. Narrow state transitions (reminder
--     flag, reveal timestamp, linked reply insert) go through SECURITY DEFINER
--     RPCs that cannot read or modify arbitrary data.
--   * authenticated is locked to the single admin UUID below via RLS.
--   * Realtime is enabled for admin live dashboard updates.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  typed_name text not null,
  normalized_name text not null,
  matched_tier text not null default 'default',
  language text not null default 'FR',
  reminder_enabled boolean not null default false,
  revealed_at timestamptz null,
  created_at timestamptz not null default now()
);

alter table public.submissions add column if not exists normalized_name text;
alter table public.submissions add column if not exists matched_tier text default 'default';
alter table public.submissions add column if not exists language text default 'FR';
alter table public.submissions add column if not exists reminder_enabled boolean default false;
alter table public.submissions add column if not exists revealed_at timestamptz;
alter table public.submissions add column if not exists created_at timestamptz default now();

create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid null references public.submissions(id) on delete set null,
  sender_name text not null,
  message text not null,
  language text not null default 'FR',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.replies add column if not exists submission_id uuid references public.submissions(id) on delete set null;
alter table public.replies add column if not exists language text default 'FR';
alter table public.replies add column if not exists is_read boolean default false;
alter table public.replies add column if not exists created_at timestamptz default now();

-- Constraints (re-created cleanly for predictable rules)
alter table public.submissions drop constraint if exists submissions_matched_tier_check;
alter table public.submissions add constraint submissions_matched_tier_check
  check (matched_tier in ('love', 'best_friend', 'absence', 'growth', 'flirt', 'mentor', 'bro', 'default'));

alter table public.submissions drop constraint if exists submissions_language_check;
alter table public.submissions add constraint submissions_language_check
  check (language in ('EN', 'FR'));

alter table public.submissions drop constraint if exists submissions_typed_name_len_check;
alter table public.submissions add constraint submissions_typed_name_len_check
  check (char_length(typed_name) between 1 and 80 and char_length(normalized_name) between 1 and 120);

alter table public.replies drop constraint if exists replies_language_check;
alter table public.replies add constraint replies_language_check
  check (language in ('EN', 'FR'));

alter table public.replies drop constraint if exists replies_lengths_check;
alter table public.replies add constraint replies_lengths_check
  check (char_length(sender_name) between 1 and 80 and char_length(message) between 1 and 1000);

create index if not exists idx_submissions_created_at on public.submissions (created_at desc);
create index if not exists idx_submissions_normalized on public.submissions (normalized_name);
create index if not exists idx_submissions_tier on public.submissions (matched_tier);
create index if not exists idx_replies_created_at on public.replies (created_at desc);
create index if not exists idx_replies_is_read on public.replies (is_read);
create index if not exists idx_replies_submission_id on public.replies (submission_id);

-- ---------------------------------------------------------------------------
-- Table privileges (TRUNCATE bypasses RLS in Postgres -> never grant to anon)
-- ---------------------------------------------------------------------------
revoke all on public.submissions from anon;
revoke all on public.replies from anon;
grant insert on public.submissions to anon;
grant insert on public.replies to anon;

revoke truncate, references, trigger on public.submissions from authenticated;
revoke truncate, references, trigger on public.replies from authenticated;
grant select, insert, update, delete on public.submissions to authenticated;
grant select, insert, update, delete on public.replies to authenticated;

-- Full row payloads for Realtime UPDATE/DELETE events
alter table public.submissions replica identity full;
alter table public.replies replica identity full;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.submissions enable row level security;
alter table public.replies enable row level security;

drop policy if exists "anon_insert_submissions" on public.submissions;
create policy "anon_insert_submissions"
  on public.submissions
  for insert
  to anon
  with check (
    char_length(btrim(typed_name)) between 1 and 80
    and char_length(btrim(normalized_name)) between 1 and 120
    and matched_tier in ('love', 'best_friend', 'absence', 'growth', 'flirt', 'mentor', 'bro', 'default')
    and language in ('EN', 'FR')
    and revealed_at is null
  );

drop policy if exists "anon_insert_replies" on public.replies;
create policy "anon_insert_replies"
  on public.replies
  for insert
  to anon
  with check (
    char_length(btrim(sender_name)) between 1 and 80
    and char_length(message) between 1 and 1000
    and language in ('EN', 'FR')
    and is_read = false
  );

-- Single-admin lock: replace UUID below if you recreate the admin account.
drop policy if exists "admin_all_submissions" on public.submissions;
create policy "admin_all_submissions"
  on public.submissions
  for all
  to authenticated
  using (auth.uid() = '01865431-7160-440e-9f10-099f00fce40d'::uuid)
  with check (auth.uid() = '01865431-7160-440e-9f10-099f00fce40d'::uuid);

drop policy if exists "admin_all_replies" on public.replies;
create policy "admin_all_replies"
  on public.replies
  for all
  to authenticated
  using (auth.uid() = '01865431-7160-440e-9f10-099f00fce40d'::uuid)
  with check (auth.uid() = '01865431-7160-440e-9f10-099f00fce40d'::uuid);

-- ---------------------------------------------------------------------------
-- Narrow SECURITY DEFINER RPCs for anonymous visitors (no data returned)
-- ---------------------------------------------------------------------------
create or replace function public.mark_submission_reminder(p_normalized_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := left(btrim(coalesce(p_normalized_name, '')), 120);
begin
  if char_length(v_norm) < 1 then
    return;
  end if;
  update public.submissions
     set reminder_enabled = true
   where id = (
     select id from public.submissions
      where normalized_name = v_norm
      order by created_at desc
      limit 1
   );
end;
$$;

create or replace function public.mark_submission_revealed(p_normalized_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := left(btrim(coalesce(p_normalized_name, '')), 120);
begin
  if char_length(v_norm) < 1 then
    return;
  end if;
  update public.submissions
     set revealed_at = coalesce(revealed_at, now())
   where id = (
     select id from public.submissions
      where normalized_name = v_norm
      order by created_at desc
      limit 1
   );
end;
$$;

create or replace function public.submit_visitor_reply(
  p_sender_name text,
  p_message text,
  p_language text default 'FR',
  p_normalized_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender text := left(btrim(coalesce(p_sender_name, '')), 80);
  v_message text := left(btrim(coalesce(p_message, '')), 1000);
  v_lang text := case when upper(coalesce(p_language, 'FR')) = 'EN' then 'EN' else 'FR' end;
  v_norm text := left(btrim(coalesce(p_normalized_name, '')), 120);
  v_sub_id uuid := null;
  v_reply_id uuid;
begin
  if char_length(v_sender) < 1 or char_length(v_message) < 1 then
    raise exception 'sender_name and message are required';
  end if;

  if char_length(v_norm) > 0 then
    select id into v_sub_id
      from public.submissions
     where normalized_name = v_norm
     order by created_at desc
     limit 1;
  end if;

  insert into public.replies (submission_id, sender_name, message, language, is_read)
  values (v_sub_id, v_sender, v_message, v_lang, false)
  returning id into v_reply_id;

  return v_reply_id;
end;
$$;

revoke all on function public.mark_submission_reminder(text) from public;
revoke all on function public.mark_submission_revealed(text) from public;
revoke all on function public.submit_visitor_reply(text, text, text, text) from public;

grant execute on function public.mark_submission_reminder(text) to anon, authenticated;
grant execute on function public.mark_submission_revealed(text) to anon, authenticated;
grant execute on function public.submit_visitor_reply(text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime publication (idempotent)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'submissions'
  ) then
    alter publication supabase_realtime add table public.submissions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'replies'
  ) then
    alter publication supabase_realtime add table public.replies;
  end if;
end $$;
