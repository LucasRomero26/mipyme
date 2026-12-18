-- Server-only tables: the Data API roles get no privileges and no policy. The ETL writes them and the
-- app's server code (db-js) reads them, both connecting as the owner (ADR 0001).

create table public.landing_figures (
  open_count integer not null,
  open_value numeric not null,
  featured   jsonb
);

alter table public.landing_figures enable row level security;
revoke all on public.landing_figures from anon, authenticated;

create table public.load_log (
  kind               text primary key check (kind in ('daily', 'weekly')),
  loaded_at          timestamptz not null,
  newest_publication timestamptz
);

alter table public.load_log enable row level security;
revoke all on public.load_log from anon, authenticated;
