-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.
-- Loaded by the weekly run from the awarded competitive processes of 2024 to 2026.

create table public.entity_indicators (
  code           text primary key,
  contracts      integer not null,
  single_bidder  integer not null,
  median_bidders numeric not null,
  level          text not null check (level in ('low', 'some', 'high', 'insufficient'))
);

alter table public.entity_indicators enable row level security;
revoke all on public.entity_indicators from anon, authenticated;

create table public.town_indicators (
  department     text not null,
  city           text not null,
  contracts      integer not null,
  single_bidder  integer not null,
  median_bidders numeric not null,
  level          text not null check (level in ('low', 'some', 'high', 'insufficient')),
  primary key (department, city)
);

alter table public.town_indicators enable row level security;
revoke all on public.town_indicators from anon, authenticated;
