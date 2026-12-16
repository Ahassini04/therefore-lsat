-- Therefore: cloud copy of each signed-in user's progress.
-- Run once in the Supabase SQL editor (Database → SQL editor → New query).

create table if not exists public.progress_docs (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  name       text        not null check (name ~ '^[A-Za-z0-9_.:@+-]{1,64}$'),
  body       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, name)
);

alter table public.progress_docs enable row level security;

-- Signed-in users reach the table through the Data API; the policies below limit them to their own rows.
grant select, insert, update, delete on public.progress_docs to authenticated;

-- Every signed-in user can read and write only their own rows.
create policy "read own progress" on public.progress_docs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own progress" on public.progress_docs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own progress" on public.progress_docs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own progress" on public.progress_docs
  for delete to authenticated using ((select auth.uid()) = user_id);
