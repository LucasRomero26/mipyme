-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.

create table public.categories (
  code       text primary key,
  name_es    text not null,
  name_en    text not null,
  synonyms   text[] not null,
  open_count integer not null
);

alter table public.categories enable row level security;
revoke all on public.categories from anon, authenticated;
