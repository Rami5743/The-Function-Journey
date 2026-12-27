-- Progress of The Function Journey: one private row for every signed-in player.
-- Run once in the SQL editor of the Supabase project. It is safe to run again.
create table if not exists public.journey_progress (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  state      jsonb not null default '{}'::jsonb check (pg_column_size(state) < 20000),
  updated_at timestamptz not null default now()
);
alter table public.journey_progress enable row level security;
grant select, insert, update on public.journey_progress to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'journey_progress' and policyname = 'journey read own') then
    create policy "journey read own" on public.journey_progress for select using (auth.uid() = user_id);
    create policy "journey insert own" on public.journey_progress for insert with check (auth.uid() = user_id);
    create policy "journey update own" on public.journey_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;
notify pgrst, 'reload schema';
