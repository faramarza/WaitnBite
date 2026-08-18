-- Wait 'n Bite — Supabase schema
--
-- Run this once against a new project (SQL editor, or `supabase db push`).
--
-- The security model in one line: the anon key that ships in the app grants
-- nothing by itself, and every policy below is keyed to auth.uid(), so a signed-
-- in user can only ever touch their own rows. Nothing here is reachable
-- anonymously — there is no public-read path to any of it.
--
-- Rows are never hard-deleted. `deleted_at` tombstones are what let a delete on
-- one phone reach another; the app purges them locally after 60 days.

-- ---------------------------------------------------------------------------
-- Profile: one row per user, holding the goal and plan.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  profile           jsonb       not null,
  daily_target_kcal integer,
  updated_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Meals. `items` stays jsonb: the food line-items are a document the client
-- owns end to end, and normalising them would buy nothing — we never query
-- inside them server-side.
-- ---------------------------------------------------------------------------
create table if not exists public.meals (
  id         text        primary key,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  day_key    text        not null,
  slot       text        not null,
  name       text,
  items      jsonb       not null default '[]'::jsonb,
  logged_at  timestamptz not null,
  photo_uri  text,
  note       text,
  source     text        not null,
  confidence text,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- The sync pull is always "my rows, changed since X" — this index serves it.
create index if not exists meals_user_updated_idx
  on public.meals (user_id, updated_at desc);
create index if not exists meals_user_day_idx
  on public.meals (user_id, day_key);

-- ---------------------------------------------------------------------------
-- Weigh-ins.
-- ---------------------------------------------------------------------------
create table if not exists public.weight_entries (
  id         text        primary key,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  day_key    text        not null,
  weight_lb  double precision not null,
  logged_at  timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create index if not exists weight_entries_user_updated_idx
  on public.weight_entries (user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Row-level security. Without these policies RLS denies everything, which is
-- the correct default — each table opts its owner in explicitly.
-- ---------------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.meals          enable row level security;
alter table public.weight_entries enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own meals" on public.meals;
create policy "own meals" on public.meals
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own weight entries" on public.weight_entries;
create policy "own weight entries" on public.weight_entries
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- AI scan metering.
--
-- The free-scan quota lives here rather than on the device, because a counter
-- the client owns is a counter the client can reset. The vision proxy calls
-- `consume_ai_scan` before spending anything on inference.
-- ---------------------------------------------------------------------------
create table if not exists public.scan_usage (
  user_id     uuid not null references auth.users (id) on delete cascade,
  period_key  text not null,           -- 'YYYY-MM'
  scans       integer not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, period_key)
);

alter table public.scan_usage enable row level security;

-- Read-only to the user: they can see their own count, but only the security-
-- definer function below may increment it.
drop policy if exists "read own usage" on public.scan_usage;
create policy "read own usage" on public.scan_usage
  for select using (auth.uid() = user_id);

/**
 * Atomically claims one scan, or returns false when the monthly free limit is
 * spent. Runs as the definer so the caller cannot write the table directly.
 *
 * The upsert is a single statement so two requests racing can't both slip past
 * the limit.
 *
 * The counter always increments, capped one past the limit. An earlier version
 * clamped it *at* the limit and then asked `scans <= p_limit`, which is true
 * forever once pinned — every free user got unlimited scans from the sixth one
 * onward. Trace it with p_limit = 5:
 *
 *   call 1 → scans 1 → 1 <= 5 → allowed
 *   call 5 → scans 5 → 5 <= 5 → allowed
 *   call 6 → scans 6 → 6 <= 5 → DENIED
 *   call 7 → scans 6 (capped) → DENIED, and the counter stops growing
 *
 * `used` is reported clamped to the limit so the app never says "8 of 5 used".
 */
create or replace function public.consume_ai_scan(p_limit integer)
returns table (allowed boolean, used integer, "limit" integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period text := to_char(now(), 'YYYY-MM');
  v_used   integer;
begin
  insert into public.scan_usage (user_id, period_key, scans, updated_at)
  values (auth.uid(), v_period, 1, now())
  on conflict (user_id, period_key) do update
    set scans = least(public.scan_usage.scans + 1, p_limit + 1),
        updated_at = now()
  returning scans into v_used;

  return query select v_used <= p_limit, least(v_used, p_limit), p_limit;
end;
$$;

revoke all on function public.consume_ai_scan(integer) from public;
grant execute on function public.consume_ai_scan(integer) to authenticated;
