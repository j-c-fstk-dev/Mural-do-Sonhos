begin;

create schema if not exists mural_private;
revoke all on schema mural_private from public, anon, authenticated;

create table mural_private.manual_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  valid_until timestamptz not null
);
alter table mural_private.manual_access enable row level security;
revoke all on mural_private.manual_access from public, anon, authenticated;

create function public.mural_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'valid_until', access.valid_until,
    'offline_until', case when access.valid_until > now()
      then least(access.valid_until, now() + interval '24 hours') end,
    'server_now', now()
  )
  from (select auth.uid() as user_id) as caller
  left join mural_private.manual_access as access using (user_id)
$$;

revoke all on function public.mural_access() from public, anon, authenticated;
grant execute on function public.mural_access() to authenticated;

commit;
