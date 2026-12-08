-- Reminders by Web Push. The server keeps only what it needs to remind:
-- each browser's subscription, the chosen times and time zone, when the app
-- was last opened and when the next sessions start. No plan content.
begin;

create table mural_private.push_devices (
  endpoint text primary key
    check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 32),
  time_zone text not null check (length(time_zone) <= 64),
  -- Minutes after midnight, local time. At most two reminders a day.
  daily_minutes smallint[] not null default '{}'
    check (cardinality(daily_minutes) <= 2
      and 0 <= all(daily_minutes) and 1440 > all(daily_minutes)),
  session_alerts boolean not null default true,
  last_daily_at timestamptz,
  last_test_at timestamptz,
  created_at timestamptz not null default now()
);
create index push_devices_user on mural_private.push_devices (user_id);

create table mural_private.push_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_open_at timestamptz not null default now()
);

create table mural_private.push_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  starts_at timestamptz not null,
  sent_at timestamptz,
  primary key (user_id, starts_at)
);

alter table mural_private.push_devices enable row level security;
alter table mural_private.push_users enable row level security;
alter table mural_private.push_sessions enable row level security;
revoke all on mural_private.push_devices, mural_private.push_users,
  mural_private.push_sessions from public, anon, authenticated;

-- Saves this browser's subscription and settings for the signed-in person.
create function public.mural_push_save(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_time_zone text,
  p_daily_minutes smallint[],
  p_session_alerts boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not exists (
    select 1 from mural_private.manual_access
    where user_id = caller and valid_until > now()
  ) then
    raise exception 'denied' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;
  insert into mural_private.push_devices as device (
    endpoint, user_id, p256dh, auth, time_zone, daily_minutes, session_alerts
  )
  values (
    p_endpoint, caller, p_p256dh, p_auth, p_time_zone,
    coalesce(p_daily_minutes, '{}'), coalesce(p_session_alerts, true)
  )
  on conflict (endpoint) do update set
    user_id = excluded.user_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    time_zone = excluded.time_zone,
    daily_minutes = excluded.daily_minutes,
    session_alerts = excluded.session_alerts;
  -- Keep the ten most recent browsers of a person.
  delete from mural_private.push_devices
  where user_id = caller and endpoint in (
    select endpoint from mural_private.push_devices
    where user_id = caller
    order by created_at desc
    offset 10
  );
  insert into mural_private.push_users (user_id) values (caller)
  on conflict (user_id) do update set last_open_at = now();
end;
$$;

create function public.mural_push_remove(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from mural_private.push_devices
  where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- The app was opened: no "come back" reminder today.
create function public.mural_push_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into mural_private.push_users (user_id)
  select auth.uid()
  where exists (
    select 1 from mural_private.push_devices where user_id = auth.uid()
  )
  on conflict (user_id) do update set last_open_at = now();
$$;

-- Replaces the upcoming sessions with the ones the app has now.
create function public.mural_push_sessions(p_starts timestamptz[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'denied' using errcode = '42501';
  end if;
  if cardinality(p_starts) > 100 then
    raise exception 'too many sessions' using errcode = '22023';
  end if;
  delete from mural_private.push_sessions
  where user_id = caller and sent_at is null;
  insert into mural_private.push_sessions (user_id, starts_at)
  select distinct caller, starts
  from unnest(coalesce(p_starts, '{}')) as starts
  where starts > now() and starts < now() + interval '62 days'
  on conflict (user_id, starts_at) do nothing;
end;
$$;

-- For the sending function only: what is due now, marked as sent.
-- Sessions are announced 15 minutes ahead. A daily reminder goes out in the
-- hour after a chosen time when the app was not opened that day and no
-- session is planned for it: daily for a week, then every three days, a last
-- message after 30 days, then nothing.
create function public.mural_push_due()
returns table (
  endpoint text,
  p256dh text,
  auth text,
  kind text,
  days_away integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  delete from mural_private.push_sessions
  where starts_at < now() - interval '2 days';

  return query
  with due as (
    update mural_private.push_sessions as session
    set sent_at = now()
    where session.sent_at is null
      and session.starts_at > now()
      and session.starts_at <= now() + interval '15 minutes'
    returning session.user_id
  )
  select distinct device.endpoint, device.p256dh, device.auth,
    'session'::text, 0
  from due
  join mural_private.push_devices as device using (user_id)
  where device.session_alerts;

  return query
  with slots as (
    select device.endpoint, device.user_id, device.time_zone,
      device.session_alerts, device.last_daily_at, slot.ord,
      (now() at time zone device.time_zone) as local_now,
      (now() at time zone device.time_zone)::date
        + make_interval(mins => slot.minute) as slot_at,
      (now() at time zone device.time_zone)::date
        - (coalesce(seen.last_open_at, device.created_at)
            at time zone device.time_zone)::date as away
    from mural_private.push_devices as device
    left join mural_private.push_users as seen using (user_id)
    cross join lateral unnest(device.daily_minutes)
      with ordinality as slot(minute, ord)
  ),
  chosen as (
    select distinct on (slots.endpoint) slots.endpoint, slots.away
    from slots
    where slots.local_now >= slots.slot_at
      and slots.local_now < slots.slot_at + interval '1 hour'
      and (slots.last_daily_at is null
        or (slots.last_daily_at at time zone slots.time_zone) < slots.slot_at)
      and slots.away >= 1
      and (slots.away <= 7
        or (slots.ord = 1 and slots.away < 30 and slots.away % 3 = 0)
        or (slots.ord = 1 and slots.away = 30))
      and not (slots.session_alerts and exists (
        select 1 from mural_private.push_sessions as session
        where session.user_id = slots.user_id
          and (session.starts_at at time zone slots.time_zone)::date
            = slots.local_now::date
      ))
    order by slots.endpoint, slots.ord
  ),
  sent as (
    update mural_private.push_devices as device
    set last_daily_at = now()
    from chosen
    where device.endpoint = chosen.endpoint
    returning device.endpoint, device.p256dh, device.auth, chosen.away
  )
  select sent.endpoint, sent.p256dh, sent.auth, 'daily'::text, sent.away
  from sent;
end;
$$;

-- For the sending function only: browsers that unsubscribed.
create function public.mural_push_forget(p_endpoints text[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from mural_private.push_devices where endpoint = any(p_endpoints);
$$;

-- For the sending function only: a test message to the person's own
-- browser, at most once every 30 seconds.
create function public.mural_push_test_target(p_user uuid, p_endpoint text)
returns table (endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = ''
as $$
  update mural_private.push_devices as device
  set last_test_at = now()
  where device.endpoint = p_endpoint
    and device.user_id = p_user
    and (device.last_test_at is null
      or device.last_test_at < now() - interval '30 seconds')
  returning device.endpoint, device.p256dh, device.auth;
$$;

revoke all on function public.mural_push_save(text, text, text, text, smallint[], boolean),
  public.mural_push_remove(text),
  public.mural_push_seen(),
  public.mural_push_sessions(timestamptz[]),
  public.mural_push_due(),
  public.mural_push_forget(text[]),
  public.mural_push_test_target(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mural_push_save(text, text, text, text, smallint[], boolean),
  public.mural_push_remove(text),
  public.mural_push_seen(),
  public.mural_push_sessions(timestamptz[])
  to authenticated;
grant execute on function public.mural_push_due(),
  public.mural_push_forget(text[]),
  public.mural_push_test_target(uuid, text)
  to service_role;

commit;
