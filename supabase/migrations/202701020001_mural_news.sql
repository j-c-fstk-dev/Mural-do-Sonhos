-- Who agreed to get tips and news by e-mail: a box left unchecked on the free
-- trial's first screen, and a switch in "Minha conta". Each address comes with
-- its own link to leave, which works without signing in.
-- Safe to run again.
begin;

create table if not exists mural_private.news (
  user_id uuid primary key references auth.users (id) on delete cascade,
  wants boolean not null,
  -- When they last said yes, and when they left: the record of the consent.
  agreed_at timestamptz,
  left_at timestamptz,
  leave_token uuid not null unique default gen_random_uuid()
);
alter table mural_private.news enable row level security;
revoke all on mural_private.news from public, anon, authenticated;

create or replace function public.mural_news()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select wants from mural_private.news where user_id = auth.uid()), false);
$$;

create or replace function public.mural_set_news(p_wants boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_wants is null or not exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
  ) then
    return false;
  end if;
  insert into mural_private.news as news (user_id, wants, agreed_at, left_at)
  values (auth.uid(), p_wants, case when p_wants then now() end,
    case when not p_wants then now() end)
  on conflict (user_id) do update set
    wants = excluded.wants,
    agreed_at = coalesce(excluded.agreed_at, news.agreed_at),
    left_at = excluded.left_at
  where news.wants <> excluded.wants;
  return true;
end;
$$;

-- The link in each e-mail. It says nothing about who the token belongs to.
create or replace function public.mural_leave_news(p_token uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update mural_private.news set wants = false, left_at = now()
  where leave_token = p_token and wants;
$$;

revoke all on function public.mural_news(), public.mural_set_news(boolean),
  public.mural_leave_news(uuid) from public, anon, authenticated;
grant execute on function public.mural_news(), public.mural_set_news(boolean)
  to authenticated;
grant execute on function public.mural_leave_news(uuid) to anon, authenticated;

-- Who can be written to today. The link goes at the end of the e-mail.
create or replace view mural_private.lista_novidades as
select
  account.email,
  (news.agreed_at at time zone 'America/Sao_Paulo')::timestamp(0) as aceitou_em,
  coalesce(trial.started_path, '') as caminho,
  case
    when exists (
      select 1 from mural_private.purchases
      where purchases.email = lower(btrim(account.email))
        and purchases.status = 'active'
    ) then 'comprou'
    when trial.ends_at > now() then 'testando'
    when trial.ends_at is not null then 'testou e não comprou'
    else 'sem compra'
  end as situacao,
  'https://muraldossonhos.netlify.app/sair/?c=' || news.leave_token
    as link_para_sair
from mural_private.news as news
join auth.users as account on account.id = news.user_id
left join mural_private.trials as trial on trial.user_id = news.user_id
where news.wants
order by news.agreed_at desc;
revoke all on mural_private.lista_novidades from public, anon, authenticated;

commit;
