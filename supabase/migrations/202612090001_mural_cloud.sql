-- Cloud copy of the plan (dreams, goals, steps, history, weeks, routines).
-- One copy per person, replaced on each save. The mural and its photos stay
-- on the device. A save names the copy it started from, so two devices
-- cannot overwrite each other without the person choosing.
begin;

create table mural_private.cloud_copies (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check (octet_length(data::text) <= 2 * 1024 * 1024),
  updated_at timestamptz not null default now()
);
alter table mural_private.cloud_copies enable row level security;
revoke all on mural_private.cloud_copies from public, anon, authenticated;

-- The person's copy and when it was saved, or null when there is none.
create function public.mural_cloud_get()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('data', copy.data, 'updated_at', copy.updated_at)
  from mural_private.cloud_copies as copy
  where copy.user_id = auth.uid()
$$;

-- When the copy was saved, without downloading it.
create function public.mural_cloud_updated_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select updated_at from mural_private.cloud_copies where user_id = auth.uid()
$$;

-- Saves the copy. p_expected is when the copy this device last saw was
-- saved (null if it never saw one). If the copy in the cloud is a different
-- one, nothing is saved and the answer says conflict, unless p_force.
create function public.mural_cloud_save(
  p_data jsonb,
  p_expected timestamptz,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_at timestamptz;
  saved_at timestamptz;
begin
  if caller is null or not exists (
    select 1 from mural_private.manual_access
    where user_id = caller and valid_until > now()
  ) then
    raise exception 'denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid copy' using errcode = '22023';
  end if;
  select updated_at into current_at
  from mural_private.cloud_copies
  where user_id = caller
  for update;
  if found and not coalesce(p_force, false)
    and current_at is distinct from p_expected then
    return jsonb_build_object('conflict', true, 'updated_at', current_at);
  end if;
  insert into mural_private.cloud_copies as copy (user_id, data, updated_at)
  values (caller, p_data, clock_timestamp())
  on conflict (user_id) do update
    set data = excluded.data, updated_at = excluded.updated_at
  returning copy.updated_at into saved_at;
  return jsonb_build_object('conflict', false, 'updated_at', saved_at);
end;
$$;

create function public.mural_cloud_delete()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from mural_private.cloud_copies where user_id = auth.uid();
$$;

revoke all on function public.mural_cloud_get(),
  public.mural_cloud_updated_at(),
  public.mural_cloud_save(jsonb, timestamptz, boolean),
  public.mural_cloud_delete()
  from public, anon, authenticated;
grant execute on function public.mural_cloud_get(),
  public.mural_cloud_updated_at(),
  public.mural_cloud_save(jsonb, timestamptz, boolean),
  public.mural_cloud_delete()
  to authenticated;

commit;
