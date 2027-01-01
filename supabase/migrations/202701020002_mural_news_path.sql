-- The list of who agreed to get news now also shows the path of who bought
-- without the free trial. Needs 202701020001_mural_news.sql. Safe to run again.
create or replace view mural_private.lista_novidades as
select
  account.email,
  (news.agreed_at at time zone 'America/Sao_Paulo')::timestamp(0) as aceitou_em,
  coalesce(bought.started_path, trial.started_path, '') as caminho,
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
left join lateral (
  select started_path from mural_private.purchases
  where purchases.email = lower(btrim(account.email))
    and purchases.started_path is not null
  order by event_at desc
  limit 1
) as bought on true
where news.wants
order by news.agreed_at desc;
revoke all on mural_private.lista_novidades from public, anon, authenticated;
