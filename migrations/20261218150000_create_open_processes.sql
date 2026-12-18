-- Server-only, like every ETL table: no privileges for the Data API roles and no policy.

create table public.entities (
  code       text primary key,
  name       text,
  nit        text,
  national   boolean not null,
  department text
);

alter table public.entities enable row level security;
revoke all on public.entities from anon, authenticated;

create table public.open_processes (
  id           text primary key,
  reference    text,
  name         text,
  entity_code  text not null,
  city         text,
  method       text not null,
  category     text,
  base_price   numeric,
  published_at timestamptz,
  deadline     timestamptz not null,
  url          text
);

alter table public.open_processes enable row level security;
revoke all on public.open_processes from anon, authenticated;
