# Contagens anônimas

O app e a página de vendas somam 1 a um total do dia no Supabase. Não vai conta,
e-mail, IP, código do aparelho nem nada que a pessoa escreveu.

## Ligar

Rode `supabase/migrations/202612310003_mural_metrics.sql` no SQL Editor. Não há
função para publicar nem variável nova: a contagem usa a URL e a chave pública do
Supabase que o app já tem. Só `muraldossonhos.netlify.app` conta; prévias e
testes ficam de fora (para testar, `VITE_MURAL_METRICS=on` ao montar o app).
Se o endereço do site mudar, troque-o em `src/data/metrics.ts`.

## Ver

```sql
select * from mural_private.relatorio;          -- tudo, em ordem
select * from mural_private.relatorio_origem;   -- página de vendas por origem
select * from mural_private.relatorio_detalhes; -- quais perguntas, falhas da IA
```

Rode uma por vez: o SQL Editor mostra só o último resultado.

## Como ler

- São aparelhos, não pessoas: celular e computador contam dois.
- Na página, cada aparelho conta no máximo uma vez por dia em cada linha, menos
  as perguntas abertas. No app, cada marco conta uma vez por aparelho.
- Quem já usava o app tem os marcos antigos contados no dia em que abre a versão
  nova.
- "Voltou depois de 7 dias" conta a partir do primeiro dia com esta versão.
- As linhas de "Começo no app" formam um funil: a maior queda entre uma linha e a
  seguinte mostra onde as pessoas param.
- A chamada é pública (quem visita não tem conta), então alguém mal-intencionado
  poderia inflar os totais. Vendas de verdade se conferem na Hotmart.

## Teste do sonho

Rode também `supabase/migrations/202701010001_mural_sales_dream.sql`. Ele acrescenta ao relatório "Testou com um sonho" e "Continuou o sonho da página de vendas", a coluna `testaram_um_sonho` em `relatorio_origem` e, em `relatorio_detalhes`, quais caminhos apareceram (`sem-caminho` quando não há um pronto). O que a pessoa escreveu nunca é contado.

O teste grátis acrescenta "Clicou em testar 3 dias" (`202701010002_mural_trial.sql`). Quem testou e quem comprou está em `mural_private.relatorio_testes`; essa lista tem e-mails e não é anônima.

## Origem

Vem de `?src=nome` ou `?utm_source=nome` no link, ou de `hsrc`, que é como a
Hotmart entrega o `src` de um link `go.hotmart.com`; sem isso, do site anterior
(instagram, facebook, tiktok, youtube, google ou outro-site). Ex.:
`https://muraldossonhos.netlify.app/conheca/?src=bio`.

## Contar algo novo

Acrescente o nome em `mural_private.metric_names` numa migração nova e chame
`count` ou `countOnce` de `src/data/metrics.ts`. Nunca passe texto da pessoa em
`detail`. Se for um tipo novo de dado, atualize a política de privacidade.
