-- The dream tried on the sales page waits for the buyer in the app.
-- Only the code of the ready path travels with the purchase ("venderbolos"):
-- never what the person wrote. Also counts the use of the test.
-- Safe to run again, before or after publishing hotmart-webhook.
begin;

alter table mural_private.purchases
  add column if not exists started_path text
  check (started_path ~ '^[a-z0-9]{1,24}$');

-- Called only by the webhook, after mural_record_purchase. Apart from it, so
-- that nothing here can ever keep a sale from giving access.
create or replace function public.mural_purchase_path(
  p_provider text,
  p_transaction text,
  p_path text
)
returns void
language sql
security definer
set search_path = ''
as $$
  update mural_private.purchases
  set started_path = p_path
  where provider = p_provider and transaction = p_transaction
    and p_path ~ '^[a-z0-9]{1,24}$';
$$;
revoke all on function public.mural_purchase_path(text, text, text)
  from public, anon, authenticated;
grant execute on function public.mural_purchase_path(text, text, text)
  to service_role;

-- The path of the caller's latest purchase, by the confirmed e-mail.
create or replace function public.mural_started_path()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select started_path from mural_private.purchases
  where status = 'active' and started_path is not null
    and email = (
      select lower(btrim(account.email)) from auth.users as account
      where account.id = auth.uid() and account.email_confirmed_at is not null
    )
  order by event_at desc
  limit 1;
$$;
revoke all on function public.mural_started_path()
  from public, anon, authenticated;
grant execute on function public.mural_started_path() to authenticated;

insert into mural_private.metric_names (position, name, section, label) values
  (17, 'site_testou_sonho', '1. Página de vendas', 'Testou com um sonho'),
  (18, 'site_viu_caminho', '1. Página de vendas', 'Caminhos mostrados no teste'),
  (27, 'app_continuou_sonho', '2. Começo no app', 'Continuou o sonho da página de vendas')
on conflict (name) do update
  set position = excluded.position,
      section = excluded.section,
      label = excluded.label;

create or replace view mural_private.relatorio_origem as
select
  case detail when '' then 'direto' else detail end as origem,
  coalesce(sum(total) filter (where name = 'site_visita'), 0) as visitas,
  coalesce(sum(total) filter (where name = 'site_viu_preco'), 0) as viram_o_preco,
  coalesce(sum(total) filter (where name = 'site_clicou_comprar'), 0) as clicaram_em_comprar,
  round(
    100.0 * coalesce(sum(total) filter (where name = 'site_clicou_comprar'), 0)
    / nullif(sum(total) filter (where name = 'site_visita'), 0), 1
  ) as clicaram_por_cem,
  coalesce(sum(total) filter (where name = 'site_testou_sonho'), 0) as testaram_um_sonho
from mural_private.metrics
where name in ('site_visita', 'site_viu_preco', 'site_clicou_comprar',
    'site_testou_sonho')
  and day > (now() at time zone 'America/Sao_Paulo')::date - 30
group by detail
order by visitas desc;

create or replace view mural_private.relatorio_detalhes as
select names.label as o_que, metrics.detail as qual, sum(metrics.total) as dias_30
from mural_private.metrics as metrics
join mural_private.metric_names as names on names.name = metrics.name
where metrics.detail <> ''
  and metrics.name not in ('site_visita', 'site_viu_telas', 'site_viu_preco',
    'site_viu_duvidas', 'site_clicou_comprar', 'site_clicou_entrar',
    'site_testou_sonho')
  and metrics.day > (now() at time zone 'America/Sao_Paulo')::date - 30
group by names.position, names.label, metrics.detail
order by names.position, dias_30 desc;

revoke all on mural_private.relatorio_origem, mural_private.relatorio_detalhes
  from public, anon, authenticated;

commit;
