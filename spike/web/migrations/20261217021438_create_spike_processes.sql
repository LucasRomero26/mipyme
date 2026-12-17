-- PROTOTYPE (spike branch, never merged).
create table public.spike_processes (
  id          text primary key,
  entity      text not null,
  department  text,
  city        text,
  method      text not null,
  base_price  numeric,
  deadline    timestamptz,
  url         text
);

alter table public.spike_processes enable row level security;

-- No grants or policies on purpose: the Data API must not serve this table.
-- Only server code reads it, as amplify_admin (ADR 0001).
