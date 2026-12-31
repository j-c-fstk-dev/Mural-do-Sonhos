-- A request the AI could not answer does not use up the day's limit.
-- Only the mural-plan function can give it back, at most 12 times a day per
-- account, so that failures cannot be used to ask without end.
-- It can run more than once.
begin;

alter table mural_private.ai_quota
  add column if not exists refunds integer not null default 0;
alter table mural_private.ai_quota
  drop constraint if exists ai_quota_requests_check;
alter table mural_private.ai_quota
  add constraint ai_quota_requests_check check (requests between 0 and 12);
alter table mural_private.ai_quota
  drop constraint if exists ai_quota_refunds_check;
alter table mural_private.ai_quota
  add constraint ai_quota_refunds_check check (refunds between 0 and 12);

create or replace function public.mural_claim_ai_request()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  today_utc date := (now() at time zone 'UTC')::date;
begin
  if not exists (
    select 1 from mural_private.manual_access
    where user_id = caller and valid_until > now()
  ) then
    return 'denied';
  end if;
  insert into mural_private.ai_quota as quota (user_id, day, requests)
  values (caller, today_utc, 1)
  on conflict (user_id) do update set
    day = excluded.day,
    requests = case when quota.day = excluded.day then quota.requests + 1 else 1 end,
    refunds = case when quota.day = excluded.day then quota.refunds else 0 end
  where quota.day <> excluded.day or quota.requests < 12;
  return case when found then 'allowed' else 'limited' end;
end;
$$;

revoke all on function public.mural_claim_ai_request() from public, anon, authenticated;
grant execute on function public.mural_claim_ai_request() to authenticated;

create or replace function public.mural_refund_ai_request(target_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update mural_private.ai_quota
  set requests = requests - 1, refunds = refunds + 1
  where user_id = target_user
    and day = (now() at time zone 'UTC')::date
    and requests > 0
    and refunds < 12;
  return found;
end;
$$;

revoke all on function public.mural_refund_ai_request(uuid) from public, anon, authenticated;
grant execute on function public.mural_refund_ai_request(uuid) to service_role;

commit;
