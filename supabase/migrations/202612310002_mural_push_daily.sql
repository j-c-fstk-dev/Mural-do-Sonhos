-- One reminder a day, also on days when the app was opened. Before, opening
-- the app for a moment was enough for the reminder of that day not to go out.
begin;

-- For the sending function only: what is due now, marked as sent.
-- Sessions are announced 15 minutes ahead. At the first chosen time, one
-- reminder goes out every day; at the second, only when the app was not
-- opened or the plant was not cared for that day. A session within two hours
-- of the time takes the place of both. After a week away it slows down: every
-- three days, a last message after 30 days, then nothing.
-- When the plant went 2 days without care (thirsty), 3 (wilting) or 5 (dry),
-- the garden reminder takes the place of the daily one.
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
        else greatest(open_slots.away, 0) end as days
    from open_slots
    where open_slots.garden
      or ((open_slots.away <= 7
          or (open_slots.ord = 1 and open_slots.away < 30
            and open_slots.away % 3 = 0)
          or (open_slots.ord = 1 and open_slots.away = 30))
        and (open_slots.ord = 1
          or open_slots.away >= 1
          or open_slots.care_away >= 1)
        and not (open_slots.session_alerts and exists (
          select 1 from mural_private.push_sessions as session
          where session.user_id = open_slots.user_id
            and (session.starts_at at time zone open_slots.time_zone)
              between open_slots.slot_at - interval '2 hours'
              and open_slots.slot_at + interval '2 hours'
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

revoke all on function public.mural_push_due()
  from public, anon, authenticated;
grant execute on function public.mural_push_due() to service_role;

commit;
