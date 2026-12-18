-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.
-- Loaded by the daily run: one row per sector a planned purchase's codes touch, read one sector at a time.

create table public.planned_purchases (
  sector          text not null,
  id              text not null,
  name            text,
  entity_code     text not null,
  city            text,
  method          text not null,
  categories      text[] not null,
  estimated_value numeric,
  month           date not null,
  primary key (sector, id)
);

alter table public.planned_purchases enable row level security;
revoke all on public.planned_purchases from anon, authenticated;
