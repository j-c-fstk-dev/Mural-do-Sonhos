# Venda pela Hotmart e lançamento

A pessoa compra na Hotmart, entra no app com **o mesmo e-mail da compra** e recebe o código de entrada. O acesso é liberado sozinho:

1. A Hotmart avisa a função `hotmart-webhook` a cada evento de venda.
2. A função confere o **hottok** (o segredo do webhook) e grava a compra em `mural_private.purchases`, pelo e-mail do comprador.
3. Quando alguém entra com esse e-mail, confirmado pelo código, o app recebe acesso até o fim do período pago. Se a compra veio antes da conta, o acesso aparece no primeiro **Verificar acesso** (ou ao entrar).
4. Reembolso, chargeback ou compra cancelada encerram o acesso na hora. Assinatura cancelada mantém o acesso até o fim do período já pago.

O acesso dado à mão pelo SQL (docs/SUPABASE.md) continua valendo e nunca é encurtado por uma compra.

## 1. Banco de dados

Aplique a migração `supabase/migrations/202612150001_mural_sales.sql`: pelo **SQL Editor** (cole e execute o arquivo inteiro) ou com `supabase db push`. As migrações anteriores precisam estar aplicadas.

## 2. Função do webhook

```sh
supabase functions deploy hotmart-webhook --project-ref SEU_PROJECT_REF --no-verify-jwt
```

O `--no-verify-jwt` é necessário: a Hotmart não manda login do Supabase. Quem prova que a chamada veio da Hotmart é o hottok.

Em **Edge Functions → Secrets**, configure:

| Nome                  | Valor                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `HOTMART_HOTTOK`      | O hottok mostrado na tela de webhook da Hotmart. Obrigatório.                                                |
| `HOTMART_PRODUCT_IDS` | Opcional. IDs dos produtos que liberam o Mural, separados por vírgula. Vazio: qualquer produto da sua conta. |
| `MURAL_ACCESS_DAYS`   | Opcional. Dias de acesso numa compra única (padrão 365). Para acesso vitalício, use 36500.                   |

Em assinaturas, o acesso vai até a próxima cobrança, com 3 dias de folga; cada renovação aprovada estende.

## 3. Webhook na Hotmart

Na Hotmart: **Ferramentas → Webhook (API e notificações) → Cadastrar webhook**.

- **URL:** `https://SEU_PROJECT_REF.supabase.co/functions/v1/hotmart-webhook`
- **Versão:** 2.0.0
- **Produto:** o do Mural
- **Eventos:** Compra aprovada, Compra completa, Compra reembolsada, Chargeback, Compra cancelada e Cancelamento de assinatura. Os outros podem ficar marcados: a função responde 200 e não muda nada.

Copie o **hottok** dessa tela para o secret `HOTMART_HOTTOK`.

Na página de obrigado da Hotmart (ou no e-mail de compra), coloque o endereço do app e o recado: _"Entre com o mesmo e-mail da compra."_

### Testar

1. Use **Enviar teste** na tela de webhook da Hotmart. Em **Edge Functions → hotmart-webhook → Logs** deve aparecer `hotmart PURCHASE_APPROVED ok` (ou `ignored` para outros eventos).
2. Confira no SQL Editor:

   ```sql
   select email, status, valid_until, updated_at
   from mural_private.purchases order by updated_at desc limit 10;
   ```

3. Faça uma compra real de valor baixo (ou com cupom) com o seu e-mail, entre no app e toque em **Verificar acesso**. Depois reembolse e confira que o acesso acaba.

Se a Hotmart mudar o formato do aviso, o log mostra `ignored no e-mail` ou `ignored no transaction`; nesse caso compare o corpo do teste (sem o hottok) com os campos lidos em `supabase/functions/_shared/hotmart.ts`.

## 4. App (Netlify)

Em **Site configuration → Environment variables**:

| Variável                        | Valor                                                     |
| ------------------------------- | --------------------------------------------------------- |
| `VITE_MURAL_ACCESS`             | `on`                                                      |
| `VITE_SUPABASE_URL`             | URL do projeto                                            |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | chave publishable                                         |
| `VITE_MURAL_BUY_URL`            | link do checkout da Hotmart (`https://pay.hotmart.com/…`) |
| `VITE_MURAL_GARDEN_PREVIEW`     | `off` (tira o simulador do jardim)                        |

Com `VITE_MURAL_BUY_URL`, a tela de entrada mostra **"Ainda não tem acesso? Comprar"** e a conta sem acesso mostra **Comprar acesso**. Depois de mudar variáveis, faça um novo deploy.

## 5. E-mails de entrada (importante para o lançamento)

O SMTP padrão do Supabase só envia para a equipe do projeto e tem limite baixo por hora. Antes de vender, configure **Authentication → SMTP Settings → Custom SMTP** com um provedor (Resend, Brevo, Amazon SES ou outro) e um remetente do seu domínio verificado. Ajuste **Authentication → Rate Limits** para o volume esperado. O modelo do e-mail com `{{ .Token }}` está em docs/SUPABASE.md.

## 6. Página de vendas e PDF de acesso

- **Página de vendas:** `https://muraldossonhos.netlify.app/conheca/` (código em `conheca/index.html` e `src/landing/`). Os botões de compra levam ao `VITE_MURAL_BUY_URL` e repassam `src`, `sck` e `utm_*` do endereço, para a Hotmart mostrar de onde veio cada venda. Na Hotmart, em **Página de Vendas**, escolha **página externa** com esse endereço.
- **PDF de acesso:** `docs/venda/como-acessar.pdf`, para **Conteúdo do Produto**. Para mudar o texto, edite `docs/venda/como-acessar.html` e rode `node scripts/make-access-pdf.cjs`.
- Os prints da página usam ilustrações próprias e dados de exemplo (`public/conheca/`).

## 7. Teste do sonho na página de vendas

Em `/conheca/`, a pessoa escreve um sonho e vê na hora um dos caminhos prontos (`src/caminhos`), sem IA e sem enviar o texto a ninguém. Depois da compra, o app oferece **Continuar este sonho**:

- **No mesmo navegador:** com a frase exata, guardada no aparelho por até 60 dias.
- **Em qualquer aparelho:** o botão de compra leva o código do caminho no `sck` (ex.: `sonhovendercomida`). A Hotmart o devolve no aviso da venda (`data.purchase.origin.sck`), e ele fica em `mural_private.purchases.started_path`. O app o lê pela conta que comprou.

Para ligar: rode `supabase/migrations/202701010001_mural_sales_dream.sql` e publique de novo a função `hotmart-webhook`, **sem verificação de JWT**. Pelo painel, cole `docs/supabase-dashboard/hotmart-webhook.ts`. A ordem não importa: uma falha aqui nunca impede o acesso.

Para conferir depois de uma compra:

```sql
select updated_at, status, started_path
from mural_private.purchases order by updated_at desc limit 10;
```

O `sck` do teste substitui um `sck` que já viesse no endereço da página; a origem da venda continua no `src`.

## 8. Teste grátis de 3 dias

Aparece em `/conheca/` só depois que a pessoa testa um sonho. Ela entra com o código por e-mail e usa o app completo por 3 dias, sem cartão, com 5 pedidos à IA no total. Um teste por e-mail, e nenhum para quem já comprou.

Rode `supabase/migrations/202701010002_mural_trial.sql` (depois do `202701010001`). O teste começa **desligado**:

```sql
update mural_private.trial_settings set enabled = true;   -- liga
update mural_private.trial_settings set enabled = false;  -- desliga
update mural_private.trial_settings set per_day = 50, ai_requests = 5;
select * from mural_private.relatorio_testes;             -- quem testou e quem comprou
```

Desligar não encerra os testes em andamento. Com o limite do dia atingido, a oferta some da página.

- **Aviso do fim:** um único e-mail nas últimas 24 horas, pelo Resend, com os segredos `mural_resend_key` e `mural_feedback_from` do Vault. Precisa do `pg_cron` ativo **antes** de rodar o SQL; se ativar depois, rode o SQL de novo.
- **Limite do Resend:** cada teste usa pelo menos dois e-mails (código e aviso). Confira o limite diário do plano antes de aumentar `per_day`.
- **Onde ficam os dados:** no navegador em que a pessoa testou, a menos que ela ligue a cópia na nuvem.

## 9. Dicas e novidades por e-mail

Na entrada do teste grátis há uma caixinha **desmarcada**; em "Minha conta", qualquer pessoa liga ou desliga. Rode `supabase/migrations/202701020001_mural_news.sql` e depois `202701020002_mural_news_path.sql`. Para ver quem aceitou:

```sql
select * from mural_private.lista_novidades;
```

- Consulte a lista **na hora de cada envio**: quem saiu não aparece mais. Não guarde cópias antigas.
- Mande um e-mail para cada pessoa, com o `link_para_sair` **dela** no fim. Nunca ponha vários endereços em "Para" ou "Cc".
- O app não envia esses e-mails sozinho.
- `relatorio_testes` mostra todos que testaram; só a `lista_novidades` serve para divulgação.

## 10. Termos de uso

A primeira tela do app pede o aceite dos termos (`/termos/`) a quem entra, comprando ou testando. Rode `supabase/migrations/202701020003_mural_terms.sql` para guardar a data e a versão em `mural_private.terms`. Ao mudar os termos, troque a data no topo da página e `TERMS` em `src/features/AccountGate.tsx`.

## Lista do lançamento

- [ ] Migração aplicada e função publicada com `--no-verify-jwt`
- [ ] Secrets `HOTMART_HOTTOK` (e, se quiser, `HOTMART_PRODUCT_IDS`, `MURAL_ACCESS_DAYS`)
- [ ] Webhook 2.0.0 cadastrado e teste da Hotmart com `ok` no log
- [ ] Custom SMTP e limites de envio
- [ ] Variáveis do Netlify, com `VITE_MURAL_GARDEN_PREVIEW=off`, e novo deploy
- [ ] Compra real de teste: entrar, editar, reembolsar, ver o bloqueio
- [ ] Secrets da IA e dos lembretes (docs/IA-DOS-SONHOS.md e docs/LEMBRETES.md), se forem no lançamento

## Mercado Pago (depois)

Dá para liberar pelo Mercado Pago do mesmo jeito: uma função recebe a notificação de pagamento (assinada com `x-signature`), busca o pagamento na API do Mercado Pago para pegar o e-mail e o status, e chama a mesma `mural_record_purchase` com `p_provider = 'mercadopago'`. A diferença é que o Mercado Pago não tem área de membros nem página de vendas prontas: seria preciso criar o checkout (Checkout Pro) e a página. Por isso a Hotmart é o caminho mais rápido para lançar.
