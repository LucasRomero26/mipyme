-- The one saved search of each account (ADR 0008). Unlike the other tables it is written by the app's users, so row
-- level security is what keeps each profile private.
create table public.search_profiles (
  account_id    text primary key default auth.uid() references auth."user" (id) on delete cascade,
  category      text not null check (category ~ '^[0-9]{6}$'),
  region        text not null default '' check (length(region) <= 60),
  amount        text not null default '' check (amount in ('', 's', 'm', 'l')),
  low_only      boolean not null default false,
  alerts        boolean not null default false,
  lang          text not null default 'es' check (lang in ('es', 'en')),
  updated_at    timestamptz not null default now(),
  last_alert_at timestamptz
);

create function public.set_search_profile_updated_at() returns trigger
  language plpgsql set search_path = ''
  as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.set_search_profile_updated_at() from public, anon, authenticated;

-- Only the columns a business edits count as an update: recording an alert must not look like one.
create trigger search_profiles_updated_at
  before update of category, region, amount, low_only, alerts, lang on public.search_profiles
  for each row execute function public.set_search_profile_updated_at();

alter table public.search_profiles enable row level security;
revoke all on public.search_profiles from anon, authenticated;

create policy search_profiles_select_own on public.search_profiles for select
  to authenticated using ((select auth.uid()) = account_id);
create policy search_profiles_insert_own on public.search_profiles for insert
  to authenticated with check ((select auth.uid()) = account_id);
create policy search_profiles_update_own on public.search_profiles for update
  to authenticated using ((select auth.uid()) = account_id)
  with check ((select auth.uid()) = account_id);
create policy search_profiles_delete_own on public.search_profiles for delete
  to authenticated using ((select auth.uid()) = account_id);

-- The owner and the dates are never the browser's to write, so those columns are left out of the grants.
grant select, delete on public.search_profiles to authenticated;
grant insert (category, region, amount, low_only, alerts, lang) on public.search_profiles to authenticated;
grant update (category, region, amount, low_only, alerts, lang) on public.search_profiles to authenticated;
