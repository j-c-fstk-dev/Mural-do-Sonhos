-- Access sold on Hotmart (or another seller later). The seller tells the
-- hotmart-webhook Edge Function about each purchase; the purchase is kept
-- here by the buyer's e-mail. Whoever signs in with that e-mail, confirmed
-- by the code sent to it, gets access until the purchase's end.
--
-- Every part of the app checks mural_private.manual_access, so purchases
-- are written there too: a row that came from a purchase follows it (a
-- refund ends it), and a row given by hand is only ever extended.
begin;

alter table mural_private.manual_access
  add column if not exists by_purchase boolean not null default false;

create table mural_private.purchases (
  provider text not null,
  transaction text not null,
  email text not null check (email = lower(btrim(email)) and email like '%@%'),
  status text not null check (status in ('active', 'revoked')),
  valid_until timestamptz not null,
  -- When the seller made the last event used here: an older event that
  -- arrives late changes nothing.
  event_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (provider, transaction)
);
create index purchases_email on mural_private.purchases (email);
alter table mural_private.purchases enable row level security;
revoke all on mural_private.purchases from public, anon, authenticated;

-- Each event once: sellers send the same one again when unsure.
create table mural_private.purchase_events (
  provider text not null,
  event_id text not null,
  event text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);
alter table mural_private.purchase_events enable row level security;
revoke all on mural_private.purchase_events from public, anon, authenticated;

-- Brings the access of the account with this e-mail in line with its
-- purchases. Only a confirmed e-mail counts.
create function mural_private.sync_purchase_access(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account uuid;
  paid_until timestamptz;
begin
  select id into account from auth.users
  where lower(email) = lower(btrim(p_email))
    and email_confirmed_at is not null
  order by created_at
  limit 1;
  if account is null then
    return;
  end if;
  select max(valid_until) into paid_until from mural_private.purchases
  where email = lower(btrim(p_email)) and status = 'active';

  if paid_until is null then
    -- No paid access: only a row that came from a purchase ends.
    update mural_private.manual_access
    set valid_until = least(valid_until, now())
    where user_id = account and by_purchase;
    return;
  end if;
  insert into mural_private.manual_access (user_id, valid_until, by_purchase)
  values (account, paid_until, true)
  on conflict (user_id) do update
  set valid_until = case
        when mural_private.manual_access.by_purchase then excluded.valid_until
        else greatest(mural_private.manual_access.valid_until, excluded.valid_until)
      end,
      by_purchase = mural_private.manual_access.by_purchase
        or excluded.valid_until > mural_private.manual_access.valid_until;
end;
$$;
revoke all on function mural_private.sync_purchase_access(text)
  from public, anon, authenticated;

-- Called only by the webhook, with the service key. With p_transaction
-- null, the change is for every purchase of the e-mail (a subscription
-- cancelled: access stays until the period paid ends). Returns 'duplicate'
-- for an event already seen, else 'ok'.
create function public.mural_record_purchase(
  p_provider text,
  p_event_id text,
  p_event text,
  p_event_at timestamptz,
  p_transaction text,
  p_email text,
  p_status text,
  p_valid_until timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  buyer text := lower(btrim(p_email));
begin
  if p_status not in ('active', 'revoked', 'ends') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  if buyer not like '%@%' then
    raise exception 'invalid e-mail' using errcode = '22023';
  end if;
  if p_event_id is not null then
    insert into mural_private.purchase_events (provider, event_id, event)
    values (p_provider, p_event_id, p_event)
    on conflict do nothing;
    if not found then
      return 'duplicate';
    end if;
  end if;

  if p_status = 'ends' then
    -- The access ends when the period paid does, not before.
    update mural_private.purchases
    set valid_until = least(valid_until, p_valid_until),
        updated_at = now()
    where email = buyer and status = 'active'
      and (p_transaction is null or transaction = p_transaction)
      and provider = p_provider;
  elsif p_transaction is not null then
    insert into mural_private.purchases as purchase
      (provider, transaction, email, status, valid_until, event_at)
    values (p_provider, p_transaction, buyer, p_status,
      case when p_status = 'revoked' then now() else p_valid_until end,
      p_event_at)
    on conflict (provider, transaction) do update
    set email = excluded.email,
        status = excluded.status,
        -- A renewal moves the end forward; a refund ends it now.
        valid_until = case when excluded.status = 'active'
          then greatest(purchase.valid_until, excluded.valid_until)
          else excluded.valid_until end,
        event_at = excluded.event_at,
        updated_at = now()
    where excluded.event_at >= purchase.event_at;
  else
    raise exception 'missing transaction' using errcode = '22023';
  end if;

  perform mural_private.sync_purchase_access(buyer);
  return 'ok';
end;
$$;
revoke all on function public.mural_record_purchase(
  text, text, text, timestamptz, text, text, text, timestamptz
) from public, anon, authenticated;
grant execute on function public.mural_record_purchase(
  text, text, text, timestamptz, text, text, text, timestamptz
) to service_role;

-- The app asks for its access after signing in: a purchase made before the
-- account existed is found here, by the confirmed e-mail.
create or replace function public.mural_access()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  caller_email text;
  until timestamptz;
begin
  if caller is not null then
    select email into caller_email from auth.users
    where id = caller and email_confirmed_at is not null;
    if caller_email is not null and exists (
      select 1 from mural_private.purchases
      where email = lower(btrim(caller_email))
    ) then
      perform mural_private.sync_purchase_access(caller_email);
    end if;
    select valid_until into until from mural_private.manual_access
    where user_id = caller;
  end if;
  return jsonb_build_object(
    'valid_until', until,
    'offline_until', case when until > now()
      then least(until, now() + interval '24 hours') end,
    'server_now', now()
  );
end;
$$;
revoke all on function public.mural_access() from public, anon, authenticated;
grant execute on function public.mural_access() to authenticated;

commit;
