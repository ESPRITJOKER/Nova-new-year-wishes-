-- ============================================================================
-- New Year 2027 Wish Hub — Nuit Dorée (Supabase PostgreSQL + RLS Schema)
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  typed_name text not null,
  normalized_name text not null,
  matched_tier text not null check (
    matched_tier in ('love', 'best_friend', 'absence', 'growth', 'flirt', 'mentor', 'bro', 'default')
  ),
  language text not null check (language in ('EN', 'FR')) default 'FR',
  reminder_enabled boolean not null default false,
  revealed_at timestamptz null,
  created_at timestamptz not null default now()
);

create index if not exists idx_submissions_created_at on public.submissions (created_at desc);
create index if not exists idx_submissions_normalized on public.submissions (normalized_name);
create index if not exists idx_submissions_tier on public.submissions (matched_tier);

create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid null references public.submissions(id) on delete set null,
  sender_name text not null,
  message text not null,
  language text not null check (language in ('EN', 'FR')) default 'FR',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_replies_created_at on public.replies (created_at desc);
create index if not exists idx_replies_is_read on public.replies (is_read);

-- Supabase API role grants
grant usage on schema public to anon, authenticated;
grant insert on public.submissions to anon;
grant insert on public.replies to anon;
grant select, insert, update, delete on public.submissions to authenticated;
grant select, insert, update, delete on public.replies to authenticated;

-- Row Level Security (RLS)
alter table public.submissions enable row level security;
alter table public.replies enable row level security;

-- Public visitors (anon): INSERT only
drop policy if exists "anon_insert_submissions" on public.submissions;
create policy "anon_insert_submissions"
  on public.submissions
  for insert
  to anon
  with check (true);

drop policy if exists "anon_insert_replies" on public.replies;
create policy "anon_insert_replies"
  on public.replies
  for insert
  to anon
  with check (true);

-- Authenticated admin: full access
drop policy if exists "admin_all_submissions" on public.submissions;
create policy "admin_all_submissions"
  on public.submissions
  for all
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

drop policy if exists "admin_all_replies" on public.replies;
create policy "admin_all_replies"
  on public.replies
  for all
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

-- Enable Realtime on both tables when it is not already enabled.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'submissions'
  ) then
    alter publication supabase_realtime add table public.submissions;
  end;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'replies'
  ) then
    alter publication supabase_realtime add table public.replies;
  end;
end $$;
