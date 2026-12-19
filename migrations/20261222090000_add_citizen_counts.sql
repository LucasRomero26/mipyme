-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.

-- Loaded by the weekly run: the citizen view's additive counts of awarded competitive processes from 2024 to 2026,
-- per slice (a sector, or 'all'), entity, town, year and method. bidders holds how many processes had 1, 2, 3, 4,
-- and 5 or more bidders. The town is null for national entities and unknown towns, which count only for the country.
create table public.citizen_counts (
  sector     text not null check (sector = 'all' or sector ~ '^[0-9]{2}$'),
  entity     text not null,
  department text,
  city       text,
  year       smallint not null,
  method     text not null check (method in
               ('minima_cuantia', 'menor_cuantia', 'subasta_inversa', 'licitacion_publica', 'concurso_meritos')),
  bidders    integer[] not null check (cardinality(bidders) = 5)
);

create index citizen_counts_sector on public.citizen_counts (sector);

alter table public.citizen_counts enable row level security;
revoke all on public.citizen_counts from anon, authenticated;

-- Every entity with an awarded process, named as SECOP spells it most often.
create table public.citizen_entities (
  code     text primary key,
  name     text,
  national boolean not null
);

alter table public.citizen_entities enable row level security;
revoke all on public.citizen_entities from anon, authenticated;

-- The sectors with awarded processes, named in both languages for the citizen view's filter.
create table public.citizen_sectors (
  code    text primary key,
  name_es text not null,
  name_en text not null
);

alter table public.citizen_sectors enable row level security;
revoke all on public.citizen_sectors from anon, authenticated;
