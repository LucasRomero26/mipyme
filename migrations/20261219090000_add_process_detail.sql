-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.

-- Null when SECOP gives no duration, a zero or "No Especificado".
alter table public.open_processes
  add column duration_amount integer,
  add column duration_unit   text check (duration_unit in ('day', 'month', 'year'));

-- Loaded by the weekly run: every category's awarded competitive processes of 2024 to 2026 nationwide.
create table public.category_indicators (
  category       text primary key,
  contracts      integer not null,
  single_bidder  integer not null,
  median_bidders numeric not null,
  level          text not null check (level in ('low', 'some', 'high', 'insufficient'))
);

alter table public.category_indicators enable row level security;
revoke all on public.category_indicators from anon, authenticated;
