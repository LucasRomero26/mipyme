-- PROTOTYPE (spike branch, never merged).
-- Columns and indexes close to the real open-processes table, so storage measured here extrapolates.
alter table public.spike_processes
  add column entity_nit    text,
  add column entity_order  text,
  add column name          text,
  add column description   text,
  add column unspsc        char(8),
  add column published_at  timestamptz,
  add column status        text;

create index spike_processes_deadline_idx on public.spike_processes (deadline);
create index spike_processes_unspsc_idx on public.spike_processes (unspsc);
create index spike_processes_department_idx on public.spike_processes (department);
