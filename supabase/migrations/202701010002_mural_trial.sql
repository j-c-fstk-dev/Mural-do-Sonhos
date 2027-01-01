-- Three free days of the whole app, for who tried a dream on the sales page.
-- One per e-mail, without a card. It starts OFF. To turn it on or off:
--   update mural_private.trial_settings set enabled = true;
--   update mural_private.trial_settings set enabled = false;
-- Turning it off stops new ones; who already started keeps the three days.
-- Needs 202701010001_mural_sales_dream.sql. Safe to run again.
begin;

create table if not exists mural_private.trial_settings (
  only_row boolean primary key default true check (only_row),
  enabled boolean not null default false,
  -- New trials a day, and requests to the AI in a whole trial.
  per_day integer not null default 50 check (per_day >= 0),
  ai_requests integer not null default 5 check (ai_requests >= 0)
);
insert into mural_private.trial_settings (only_row) values (true)
on conflict do nothing;

create table if not exists mural_private.trials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The address without tricks (ana+2@, a.na@gmail): one trial for each.
  email_key text not null unique,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  -- The code of the ready path tried on the sales page, if any.
  started_path text check (started_path ~ '^[a-z0-9]{1,24}$'),
  ai_used integer not null default 0 check (ai_used >= 0),
  reminded_at timestamptz
);
alter table mural_private.trial_settings enable row level security;
alter table mural_private.trials enable row level security;
revoke all on mural_private.trial_settings, mural_private.trials
  from public, anon, authenticated;

create or replace function mural_private.email_key(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when domain in ('gmail.com', 'googlemail.com')
      then replace(name, '.', '') || '@gmail.com'
    else name || '@' || domain
  end
  from (
    select split_part(split_part(lower(btrim(p_email)), '@', 1), '+', 1) as name,
      split_part(lower(btrim(p_email)), '@', 2) as domain
  ) as parts;
$$;

-- When the trial of this account ends, while nothing longer was bought.
create or replace function mural_private.trial_until(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select trial.ends_at
  from mural_private.trials as trial
  join mural_private.manual_access as access using (user_id)
  where trial.user_id = p_user and access.valid_until <= trial.ends_at;
$$;
revoke all on function mural_private.email_key(text),
  mural_private.trial_until(uuid) from public, anon, authenticated;

create or replace function mural_private.trials_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select settings.enabled and settings.per_day > (
      select count(*) from mural_private.trials
      where started_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo')
        at time zone 'America/Sao_Paulo'
    )
    from mural_private.trial_settings as settings
  ), false);
$$;
revoke all on function mural_private.trials_open()
  from public, anon, authenticated;

-- The sales page asks whether to offer the trial.
create or replace function public.mural_trial_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select mural_private.trials_open();
$$;
revoke all on function public.mural_trial_open() from public;
grant execute on function public.mural_trial_open() to anon, authenticated;

-- Starts the caller's trial: 'ok', 'used' (this e-mail already had access),
-- 'closed' (off, or the day's limit) or 'denied' (e-mail not confirmed).
create or replace function public.mural_start_trial(p_path text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  address text;
  finish timestamptz := now() + interval '3 days';
begin
  select lower(btrim(email)) into address from auth.users
  where id = caller and email_confirmed_at is not null;
  if address is null then
    return 'denied';
  end if;
  -- One at a time, so that the day's limit holds.
  perform pg_advisory_xact_lock(hashtext('mural_start_trial'));
  if exists (select 1 from mural_private.manual_access where user_id = caller)
    or exists (select 1 from mural_private.purchases where email = address)
    or exists (
      select 1 from mural_private.trials
      where email_key = mural_private.email_key(address)
    ) then
    return 'used';
  end if;
  if not mural_private.trials_open() then
    return 'closed';
  end if;
  insert into mural_private.trials (user_id, email_key, ends_at, started_path)
  values (caller, mural_private.email_key(address), finish,
    case when p_path ~ '^[a-z0-9]{1,24}$' then p_path end);
  insert into mural_private.manual_access (user_id, valid_until)
  values (caller, finish);
  return 'ok';
end;
$$;
revoke all on function public.mural_start_trial(text)
  from public, anon, authenticated;
grant execute on function public.mural_start_trial(text) to authenticated;

-- As before, and now also says until when the trial goes (or went).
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
    'server_now', now(),
    'trial_until', mural_private.trial_until(caller)
  );
end;
$$;
revoke all on function public.mural_access() from public, anon, authenticated;
grant execute on function public.mural_access() to authenticated;

-- The path of the latest purchase or, without one, of the trial.
create or replace function public.mural_started_path()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select started_path from mural_private.purchases
      where status = 'active' and started_path is not null
        and email = (
          select lower(btrim(account.email)) from auth.users as account
          where account.id = auth.uid()
            and account.email_confirmed_at is not null
        )
      order by event_at desc
      limit 1
    ),
    (select started_path from mural_private.trials where user_id = auth.uid())
  );
$$;
revoke all on function public.mural_started_path()
  from public, anon, authenticated;
grant execute on function public.mural_started_path() to authenticated;

-- As before (12 a day), and a few in the whole trial.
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
  if mural_private.trial_until(caller) is not null then
    update mural_private.trials
    set ai_used = ai_used + 1
    where user_id = caller
      and ai_used < (select ai_requests from mural_private.trial_settings);
    if not found then
      return 'limited';
    end if;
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
  if not found then
    return false;
  end if;
  update mural_private.trials
  set ai_used = ai_used - 1
  where user_id = target_user and ai_used > 0;
  return true;
end;
$$;
revoke all on function public.mural_refund_ai_request(uuid) from public, anon, authenticated;
grant execute on function public.mural_refund_ai_request(uuid) to service_role;

-- One e-mail in the last day of the trial, through Resend, with the secrets
-- of "Erros e sugestões" (mural_resend_key and mural_feedback_from). Without
-- them, nothing is sent. Returns how many left.
create or replace function mural_private.remind_trials()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text;
  sender text;
  trial record;
  sent integer := 0;
begin
  select btrim(decrypted_secret) into api_key
  from vault.decrypted_secrets where name = 'mural_resend_key';
  select btrim(decrypted_secret) into sender
  from vault.decrypted_secrets where name = 'mural_feedback_from';
  if coalesce(api_key, '') = '' or coalesce(sender, '') = '' then
    return 0;
  end if;
  for trial in
    update mural_private.trials as ending
    set reminded_at = now()
    from auth.users as account
    where account.id = ending.user_id
      and ending.reminded_at is null
      and ending.ends_at > now()
      and ending.ends_at <= now() + interval '24 hours'
      and mural_private.trial_until(ending.user_id) is not null
    returning account.email,
      ending.ends_at at time zone 'America/Sao_Paulo' as finish
  loop
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || api_key
      ),
      body := jsonb_build_object(
        'from', 'Mural dos Sonhos <' || sender || '>',
        'to', jsonb_build_array(trial.email),
        'reply_to', 'natejorgek@gmail.com',
        'subject', 'Seu teste do Mural dos Sonhos termina em breve',
        'text', 'Oi!' || E'\n\n'
          || 'Seus 3 dias de teste do Mural dos Sonhos terminam em '
          || to_char(trial.finish, 'DD/MM "às" HH24:MI')
          || ' (horário de Brasília).' || E'\n\n'
          || 'Para continuar de onde parou, abra o app no mesmo aparelho e toque em "Garantir 1 ano". São R$ 47 por 1 ano, sem mensalidade e com 7 dias de garantia. Na compra, use este mesmo e-mail.'
          || E'\n\n' || 'https://muraldossonhos.netlify.app/' || E'\n\n'
          || 'Se não quiser continuar, não precisa fazer nada: não há cobrança. Este é o único aviso sobre o teste.'
          || E'\n\n' || 'Dúvidas? É só responder este e-mail.'
      ),
      timeout_milliseconds := 30000
    );
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;
revoke all on function mural_private.remind_trials()
  from public, anon, authenticated;

-- Every hour, at minute 20. The same name replaces the schedule.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mural-trial', '20 * * * *',
      'select mural_private.remind_trials()');
  else
    raise notice 'pg_cron is off: no e-mail before the trial ends.';
  end if;
end;
$$;

insert into mural_private.metric_names (position, name, section, label) values
  (19, 'site_clicou_testar', '1. Página de vendas', 'Clicou em testar 3 dias')
on conflict (name) do update
  set position = excluded.position,
      section = excluded.section,
      label = excluded.label;

create or replace view mural_private.relatorio_detalhes as
select names.label as o_que, metrics.detail as qual, sum(metrics.total) as dias_30
from mural_private.metrics as metrics
join mural_private.metric_names as names on names.name = metrics.name
where metrics.detail <> ''
  and metrics.name not in ('site_visita', 'site_viu_telas', 'site_viu_preco',
    'site_viu_duvidas', 'site_clicou_comprar', 'site_clicou_entrar',
    'site_testou_sonho', 'site_clicou_testar')
  and metrics.day > (now() at time zone 'America/Sao_Paulo')::date - 30
group by names.position, names.label, metrics.detail
order by names.position, dias_30 desc;

-- Each trial: who, which path, and whether it became a purchase.
create or replace view mural_private.relatorio_testes as
select
  account.email,
  (trial.started_at at time zone 'America/Sao_Paulo')::timestamp(0) as comecou,
  (trial.ends_at at time zone 'America/Sao_Paulo')::timestamp(0) as termina,
  coalesce(trial.started_path, 'sem-caminho') as caminho,
  trial.ai_used as pedidos_ia,
  case
    when bought.status = 'active' then 'comprou'
    when bought.status = 'revoked' then 'comprou e devolveu'
    when trial.ends_at > now() then 'testando'
    else 'terminou sem comprar'
  end as situacao
from mural_private.trials as trial
join auth.users as account on account.id = trial.user_id
left join lateral (
  select status from mural_private.purchases
  where purchases.email = lower(btrim(account.email))
  order by event_at desc
  limit 1
) as bought on true
order by trial.started_at desc;
revoke all on mural_private.relatorio_testes, mural_private.relatorio_detalhes
  from public, anon, authenticated;

commit;
