-- Ratings of levels in The Function Journey, by name. Safe to run more than once.
create table if not exists public.journey_ratings (
  user_id    uuid not null references auth.users(id) on delete cascade,
  level      text not null check (char_length(level) between 1 and 60),
  rating     smallint not null check (rating between 1 and 4), -- 1 better to skip, 2 fine, 3 good, 4 excellent
  solved     boolean not null default false,                   -- false: rated after watching a solution
  version    text not null default '' check (char_length(version) < 60), -- what was filtered out, if anything
  name       text,
  updated_at timestamptz not null default now(),
  primary key (user_id, level)
);
-- a comment, which may come without a rating
alter table public.journey_ratings add column if not exists comment text check (char_length(comment) <= 1000);
alter table public.journey_ratings alter column rating drop not null;
alter table public.journey_ratings enable row level security;
revoke all on public.journey_ratings from anon, authenticated;
grant select, insert, update on public.journey_ratings to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'journey_ratings' and policyname = 'ratings read own') then
    create policy "ratings read own" on public.journey_ratings for select using (auth.uid() = user_id);
    create policy "ratings insert own" on public.journey_ratings for insert with check (auth.uid() = user_id);
    create policy "ratings update own" on public.journey_ratings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;

-- The name comes from the account itself, whatever the browser sends.
create or replace function public.journey_rating_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name') into new.name from auth.users u where u.id = new.user_id;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.journey_rating_name() from public, anon, authenticated;
drop trigger if exists journey_rating_name on public.journey_ratings;
create trigger journey_rating_name before insert or update on public.journey_ratings for each row execute function public.journey_rating_name();

-- Totals without names, open to everybody. tools/ratings.mjs prints them.
create or replace function public.journey_rating_summary()
returns table (level text, rating smallint, solved boolean, votes bigint)
language sql stable security definer set search_path = '' as $$
  select r.level, r.rating, r.solved, count(*) from public.journey_ratings r where r.rating is not null group by 1, 2, 3
$$;
revoke all on function public.journey_rating_summary() from public;
grant execute on function public.journey_rating_summary() to anon, authenticated;
notify pgrst, 'reload schema';
