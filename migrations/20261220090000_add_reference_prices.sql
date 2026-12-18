-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.

-- Loaded by the weekly run: awarded values of 2024 to 2026 per category (6 digits) or family (4 digits) and method,
-- only where at least 5 contracts give a figure.
create table public.reference_prices (
  code      text not null,
  method    text not null check (method in
              ('minima_cuantia', 'menor_cuantia', 'subasta_inversa', 'licitacion_publica', 'concurso_meritos')),
  contracts integer not null,
  p25       numeric not null,
  median    numeric not null,
  p75       numeric not null,
  primary key (code, method)
);

alter table public.reference_prices enable row level security;
revoke all on public.reference_prices from anon, authenticated;

-- One row, loaded by the weekly run: the whole country's competition and the value awarded in its last full year.
create table public.national_figures (
  contracts     integer not null,
  single_bidder integer not null,
  value_year    integer not null,
  awarded_value numeric not null
);

alter table public.national_figures enable row level security;
revoke all on public.national_figures from anon, authenticated;
