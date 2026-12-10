-- Garden reminders: "your plant is thirsty". The server keeps only whether
-- the person has a plant (and wants this reminder) and the last day they
-- cared for it. Nothing about the plan.
begin;

alter table mural_private.push_users
  add column garden_on boolean not null default false,
  add column last_care_on date;

-- The app tells when the plant was last cared for.
create function public.mural_push_garden(p_planted boolean, p_last_care date)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into mural_private.push_users (user_id, garden_on, last_care_on)
  select auth.uid(), coalesce(p_planted, false),
    case when p_last_care between current_date - 400 and current_date + 1
      then p_last_care end
  where exists (
    select 1 from mural_private.push_devices where user_id = auth.uid()
  )
  on conflict (user_id) do update set
    garden_on = excluded.garden_on,
    last_care_on = excluded.last_care_on;
$$;

-- As before, plus the garden: at the first chosen time of the day, when the
-- plant went 2 days without care (thirsty), 3 (wilting) or 5 (dry), a garden
-- reminder goes out in place of the daily one.
create or replace function public.mural_push_due()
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
            at time zone device.time_zone)::date as away,
      case when seen.garden_on then
        (now() at time zone device.time_zone)::date - seen.last_care_on
      end as care_away
    from mural_private.push_devices as device
    left join mural_private.push_users as seen using (user_id)
    cross join lateral unnest(device.daily_minutes)
      with ordinality as slot(minute, ord)
  ),
  open_slots as (
    select slots.*,
      (slots.ord = 1 and slots.care_away in (2, 3, 5)) as garden
    from slots
    where slots.local_now >= slots.slot_at
      and slots.local_now < slots.slot_at + interval '1 hour'
      and (slots.last_daily_at is null
        or (slots.last_daily_at at time zone slots.time_zone) < slots.slot_at)
  ),
  chosen as (
    select distinct on (open_slots.endpoint) open_slots.endpoint,
      open_slots.garden,
      case when open_slots.garden then open_slots.care_away
        else open_slots.away end as days
    from open_slots
    where open_slots.garden
      or (open_slots.away >= 1
        and (open_slots.away <= 7
          or (open_slots.ord = 1 and open_slots.away < 30
            and open_slots.away % 3 = 0)
          or (open_slots.ord = 1 and open_slots.away = 30))
        and not (open_slots.session_alerts and exists (
          select 1 from mural_private.push_sessions as session
          where session.user_id = open_slots.user_id
            and (session.starts_at at time zone open_slots.time_zone)::date
              = open_slots.local_now::date
        )))
    order by open_slots.endpoint, open_slots.garden desc, open_slots.ord
  ),
  sent as (
    update mural_private.push_devices as device
    set last_daily_at = now()
    from chosen
    where device.endpoint = chosen.endpoint
    returning device.endpoint, device.p256dh, device.auth, chosen.garden,
      chosen.days
  )
  select sent.endpoint, sent.p256dh, sent.auth,
    case when sent.garden then 'garden' else 'daily' end::text, sent.days
  from sent;
end;
$$;

revoke all on function public.mural_push_garden(boolean, date),
  public.mural_push_due()
  from public, anon, authenticated;
grant execute on function public.mural_push_garden(boolean, date)
  to authenticated;
grant execute on function public.mural_push_due() to service_role;

commit;
