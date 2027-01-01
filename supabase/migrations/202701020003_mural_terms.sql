-- Keeps when each account agreed to the terms of use (/termos/), and to which
-- version: the box on the app's first screen. Safe to run again.
begin;

create table if not exists mural_private.terms (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The day on top of the terms page.
  version date not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table mural_private.terms enable row level security;
revoke all on mural_private.terms from public, anon, authenticated;

create or replace function public.mural_accept_terms(p_version date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_version is null or p_version > current_date + 1 or not exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
  ) then
    return false;
  end if;
  -- The first time counts.
  insert into mural_private.terms (user_id, version)
  values (auth.uid(), p_version)
  on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.mural_accept_terms(date)
  from public, anon, authenticated;
grant execute on function public.mural_accept_terms(date) to authenticated;

commit;
