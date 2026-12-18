-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.

-- Loaded by the weekly run: up to three companies (never natural persons) per entity and family, with the contracts
-- each won from 2024 to 2026, only where the entity signed at least 5 contracts of the family with companies.
create table public.frequent_winners (
  entity    text not null,
  family    text not null,
  contracts integer not null,
  rank      smallint not null check (rank between 1 and 3),
  company   text not null,
  won       integer not null,
  primary key (entity, family, rank)
);

alter table public.frequent_winners enable row level security;
revoke all on public.frequent_winners from anon, authenticated;
