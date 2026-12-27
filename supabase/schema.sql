-- Entebbe Botanical Gardens 3D — Supabase PostgreSQL Schema
-- Tables: leaderboard_entries, community_pins

create table if not exists public.leaderboard_entries (
  id text primary key,
  name text not null check (char_length(name) between 1 and 24),
  score integer not null check (score >= 0),
  distance_meters integer not null check (distance_meters >= 0),
  seeds_collected integer not null check (seeds_collected >= 0),
  zone text not null check (char_length(zone) between 1 and 32),
  created_at timestamptz not null default now()
);

create index if not exists leaderboard_entries_rank_idx
  on public.leaderboard_entries (score desc, created_at asc, id asc);

alter table public.leaderboard_entries enable row level security;

create policy "Public read leaderboard"
  on public.leaderboard_entries
  for select
  to anon, authenticated
  using (true);

create policy "Public submit leaderboard"
  on public.leaderboard_entries
  for insert
  to anon, authenticated
  with check (
    id ~ '^run-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    and char_length(name) between 1 and 24
    and char_length(zone) between 1 and 32
    and score >= 0
    and distance_meters >= 0
    and seeds_collected >= 0
  );

create table if not exists public.community_pins (
  id text primary key,
  kind text not null check (kind in ('wildlife', 'bird', 'mud_hazard', 'flood_alert', 'shelter')),
  label text not null check (char_length(label) between 1 and 64),
  note text not null check (char_length(note) between 1 and 120),
  author text not null check (char_length(author) between 1 and 24),
  x double precision not null,
  z double precision not null,
  lat double precision not null,
  lon double precision not null,
  created_at bigint not null,
  expires_at bigint not null
);

create index if not exists community_pins_active_idx
  on public.community_pins (expires_at desc, created_at desc);

alter table public.community_pins enable row level security;

create policy "Public read community pins"
  on public.community_pins
  for select
  to anon, authenticated
  using (true);

create policy "Public submit community pins"
  on public.community_pins
  for insert
  to anon, authenticated
  with check (
    char_length(id) between 4 and 64
    and kind in ('wildlife', 'bird', 'mud_hazard', 'flood_alert', 'shelter')
    and char_length(note) between 1 and 120
    and char_length(author) between 1 and 24
    and expires_at > created_at
  );

create table if not exists public.rally_times (
  id text primary key,
  name text not null check (char_length(name) between 1 and 24),
  course text not null check (course in ('Circuit', 'Stage')),
  car text not null check (char_length(car) between 1 and 32),
  conditions text not null check (char_length(conditions) between 1 and 32),
  time_seconds double precision not null check (time_seconds > 0 and time_seconds < 36000),
  penalty_seconds integer not null default 0 check (penalty_seconds >= 0),
  created_at timestamptz not null default now()
);

create index if not exists rally_times_rank_idx
  on public.rally_times (course, time_seconds asc, created_at asc);

alter table public.rally_times enable row level security;

create policy "Public read rally times"
  on public.rally_times
  for select
  to anon, authenticated
  using (true);

create policy "Public submit rally times"
  on public.rally_times
  for insert
  to anon, authenticated
  with check (
    id ~ '^rally-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    and char_length(name) between 1 and 24
    and course in ('Circuit', 'Stage')
    and char_length(car) between 1 and 32
    and char_length(conditions) between 1 and 32
    and time_seconds > 0
    and time_seconds < 36000
    and penalty_seconds >= 0
  );
