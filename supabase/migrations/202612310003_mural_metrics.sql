-- Anonymous counts of how the sales page and the app are used.
-- Only totals per day are kept: nothing here says who did what.
-- Read them with:  select * from mural_private.relatorio;
-- Safe to run again.
begin;

-- What can be counted, with its name in the report.
create table if not exists mural_private.metric_names (
  name text primary key check (name ~ '^[a-z0-9_]{1,40}$'),
  position integer not null,
  section text not null,
  label text not null
);
insert into mural_private.metric_names (position, name, section, label) values
  (10, 'site_visita', '1. Página de vendas', 'Visitou a página'),
  (11, 'site_viu_telas', '1. Página de vendas', 'Chegou às telas do app'),
  (12, 'site_viu_preco', '1. Página de vendas', 'Chegou ao preço'),
  (13, 'site_viu_duvidas', '1. Página de vendas', 'Chegou às perguntas frequentes'),
  (14, 'site_abriu_duvida', '1. Página de vendas', 'Abriu uma pergunta'),
  (15, 'site_clicou_comprar', '1. Página de vendas', 'Clicou em comprar'),
  (16, 'site_clicou_entrar', '1. Página de vendas', 'Clicou em entrar no app'),
  (20, 'app_entrou', '2. Começo no app', 'Entrou no app'),
  (21, 'app_sonho', '2. Começo no app', 'Contou um sonho'),
  (22, 'app_caminho', '2. Começo no app', 'Montou o caminho'),
  (23, 'app_compromisso', '2. Começo no app', 'Fez o compromisso'),
  (24, 'app_primeiro_passo', '2. Começo no app', 'Fez o primeiro passo'),
  (25, 'app_etapa', '2. Começo no app', 'Conquistou uma etapa'),
  (26, 'app_realizou', '2. Começo no app', 'Realizou um sonho'),
  (30, 'app_abriu', '3. Hábito', 'Abriu o app (uma vez por dia)'),
  (31, 'app_voltou_1', '3. Hábito', 'Voltou depois de 1 dia ou mais'),
  (32, 'app_voltou_7', '3. Hábito', 'Voltou depois de 7 dias ou mais'),
  (33, 'app_voltou_30', '3. Hábito', 'Voltou depois de 30 dias ou mais'),
  (40, 'app_mural', '4. O que usou', 'Montou um mural'),
  (41, 'app_planta', '4. O que usou', 'Plantou no jardim'),
  (42, 'app_diario', '4. O que usou', 'Escreveu no diário'),
  (43, 'app_lembretes', '4. O que usou', 'Ligou os lembretes'),
  (44, 'app_nuvem', '4. O que usou', 'Ligou a cópia na nuvem'),
  (45, 'app_compartilhou', '4. O que usou', 'Compartilhou ou baixou uma imagem'),
  (50, 'ia_pedido', '5. IA', 'Pedidos à IA'),
  (51, 'ia_falhou', '5. IA', 'Pedidos que falharam'),
  (52, 'ia_refez', '5. IA', 'Pediu para mudar o caminho'),
  (53, 'caminho_aceito', '5. IA', 'Caminhos aceitos')
on conflict (name) do update
  set position = excluded.position,
      section = excluded.section,
      label = excluded.label;

create table if not exists mural_private.metrics (
  day date not null,
  name text not null references mural_private.metric_names (name),
  -- Where the visit came from, or which kind: never anything a person wrote.
  detail text not null default '' check (detail ~ '^[a-z0-9_-]{0,30}$'),
  total integer not null check (total > 0),
  primary key (day, name, detail)
);

alter table mural_private.metric_names enable row level security;
alter table mural_private.metrics enable row level security;
revoke all on mural_private.metric_names, mural_private.metrics
  from public, anon, authenticated;

-- Adds one to a total of today. Anyone can call it, since visitors of the
-- sales page have no account: it only accepts the names above, reads nothing,
-- and keeps a limited number of rows per day.
create or replace function public.mural_count(
  p_name text,
  p_detail text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  kind text := lower(coalesce(p_detail, ''));
begin
  if not exists (
    select 1 from mural_private.metric_names where name = p_name
  ) then
    return;
  end if;
  if kind !~ '^[a-z0-9_-]{0,30}$' then
    kind := 'outros';
  end if;
  if kind not in ('', 'outros') and not exists (
    select 1 from mural_private.metrics
    where day = today and name = p_name and detail = kind
  ) and (
    select count(*) from mural_private.metrics
    where day = today and name = p_name
  ) >= 40 then
    kind := 'outros';
  end if;
  insert into mural_private.metrics as metric (day, name, detail, total)
  values (today, p_name, kind, 1)
  on conflict (day, name, detail) do update
    set total = metric.total + 1
    where metric.total < 1000000;
end;
$$;

revoke all on function public.mural_count(text, text)
  from public, anon, authenticated;
grant execute on function public.mural_count(text, text)
  to anon, authenticated;

-- The whole report, in order.
create or replace view mural_private.relatorio as
with today as (select (now() at time zone 'America/Sao_Paulo')::date as day)
select
  names.section as parte,
  names.label as o_que,
  coalesce(sum(metrics.total) filter (where metrics.day = today.day), 0) as hoje,
  coalesce(sum(metrics.total) filter (where metrics.day > today.day - 7), 0) as dias_7,
  coalesce(sum(metrics.total) filter (where metrics.day > today.day - 30), 0) as dias_30,
  coalesce(sum(metrics.total), 0) as total
from mural_private.metric_names as names
cross join today
left join mural_private.metrics as metrics on metrics.name = names.name
group by names.position, names.section, names.label
order by names.position;

-- The sales page by where people came from, in the last 30 days.
create or replace view mural_private.relatorio_origem as
select
  case detail when '' then 'direto' else detail end as origem,
  coalesce(sum(total) filter (where name = 'site_visita'), 0) as visitas,
  coalesce(sum(total) filter (where name = 'site_viu_preco'), 0) as viram_o_preco,
  coalesce(sum(total) filter (where name = 'site_clicou_comprar'), 0) as clicaram_em_comprar,
  round(
    100.0 * coalesce(sum(total) filter (where name = 'site_clicou_comprar'), 0)
    / nullif(sum(total) filter (where name = 'site_visita'), 0), 1
  ) as clicaram_por_cem
from mural_private.metrics
where name in ('site_visita', 'site_viu_preco', 'site_clicou_comprar')
  and day > (now() at time zone 'America/Sao_Paulo')::date - 30
group by detail
order by visitas desc;

-- The kinds of each count (which question, why the AI failed), last 30 days.
create or replace view mural_private.relatorio_detalhes as
select names.label as o_que, metrics.detail as qual, sum(metrics.total) as dias_30
from mural_private.metrics as metrics
join mural_private.metric_names as names on names.name = metrics.name
where metrics.detail <> ''
  and metrics.name not in ('site_visita', 'site_viu_telas', 'site_viu_preco',
    'site_viu_duvidas', 'site_clicou_comprar', 'site_clicou_entrar')
  and metrics.day > (now() at time zone 'America/Sao_Paulo')::date - 30
group by names.position, names.label, metrics.detail
order by names.position, dias_30 desc;

revoke all on mural_private.relatorio, mural_private.relatorio_origem,
  mural_private.relatorio_detalhes from public, anon, authenticated;

commit;
