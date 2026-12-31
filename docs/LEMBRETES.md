# Lembretes por notificação

O app manda três tipos de lembrete pelo navegador (Web Push):

- **Lembrete diário** no horário que a pessoa escolhe (19:00, se ela não mudar), todo dia, mesmo que ela já tenha aberto o app. O segundo horário, opcional, só avisa se o dia ainda estiver sem nada feito. Depois de uma semana sem abrir o app, a frequência diminui:
  - até 30 dias, a cada 3 dias;
  - no dia 30, uma mensagem de despedida;
  - depois disso, nada.

  O servidor manda uma frase geral (`supabase/functions/_shared/reminders.ts`). O aparelho a troca por uma pergunta sobre o dia, quando pode: “Já fez o passo de hoje?” com o nome do passo, uma sessão do dia ou um convite para o jardim, em rodízio. Se a pessoa já cuidou do sonho, convida a escrever no diário. No Android e no computador, o aviso tem o botão **Já fiz**, que marca o passo. No iPhone, tocar no aviso abre o passo.

- **Planta com sede** no primeiro horário escolhido, quando a planta do jardim fica sem cuidado: com 2 dias (sede), 3 dias (murchando) e 5 dias (seca). Nesses dias, ele substitui o lembrete diário. Cuidar é regar, fazer um passo ou escrever no diário. A pessoa pode desligar esse aviso em **Lembretes**.

- **Aviso de sessão** 15 minutos antes de cada sessão da rotina que tem horário. Ele substitui o lembrete diário que cairia até 2 horas antes ou depois da sessão.

O servidor guarda só o necessário para lembrar:

- a inscrição de cada navegador;
- o fuso horário;
- os horários escolhidos;
- o dia em que a pessoa abriu o app;
- se existe uma planta no jardim e o último dia em que ela foi cuidada (nunca o que foi feito);
- o horário de início das sessões.

Títulos, passos e anotações continuam só no aparelho. O app deixa um bilhete com o passo de hoje no próprio aparelho (`src/data/pushNote.ts`), e quem escreve a pergunta é o `public/push-sw.js`, ao receber o aviso. A pessoa pode desligar isso em **Mostrar o nome do passo no aviso**. Os lembretes exigem conta, então só funcionam com `VITE_MURAL_ACCESS=on`.

**Onde funciona:**

- **Android e computador:** no navegador, sem instalar o app.
- **iPhone e iPad (iOS 16.4 ou mais novo):** só com o app adicionado à Tela de Início.

## Configurar

### 1. Gerar as chaves VAPID

No computador, rode:

```bash
npx web-push generate-vapid-keys
```

O comando mostra uma **Public Key** e uma **Private Key**. A pública vai no app. A privada fica só nos Secrets do Supabase.

### 2. Criar as tabelas

No Supabase, abra **SQL Editor → New query**. Cole e execute todo o arquivo [202612080001_mural_push.sql](../supabase/migrations/202612080001_mural_push.sql).

Depois, para o aviso da planta com sede, execute também [202612110001_mural_push_garden.sql](../supabase/migrations/202612110001_mural_push_garden.sql). Para o lembrete sair todo dia, execute também [202612310002_mural_push_daily.sql](../supabase/migrations/202612310002_mural_push_daily.sql). Quem já tinha os lembretes funcionando só precisa executar este último arquivo e publicar de novo a função `mural-push` (passo 3) com o novo [mural-push.ts](supabase-dashboard/mural-push.ts).

### 3. Criar a função `mural-push`

1. Em **Edge Functions → Deploy a new function → Via Editor**, crie a função com o nome `mural-push`.
2. Cole o conteúdo de [mural-push.ts](supabase-dashboard/mural-push.ts) e publique.
3. Nos detalhes da função, **desligue "Verify JWT" (Enforce JWT verification)**. Quem chama a função é o agendador, que se identifica com um segredo próprio. O botão de teste do app manda a sessão da pessoa, e a própria função confere essa sessão.

O arquivo `mural-push.ts` é gerado por `npm run build:dashboard` a partir de `supabase/functions`. Não edite à mão.

### 4. Cadastrar os Secrets

Em **Edge Functions → Secrets**, cadastre:

| Nome                           | Valor                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| `MURAL_PUSH_VAPID_PUBLIC_KEY`  | a Public Key do passo 1                                                             |
| `MURAL_PUSH_VAPID_PRIVATE_KEY` | a Private Key do passo 1                                                            |
| `MURAL_PUSH_SUBJECT`           | a URL do app, por exemplo `https://seu-app.netlify.app`, ou um `mailto:` de contato |
| `MURAL_PUSH_CRON_SECRET`       | um texto longo e aleatório, por exemplo a saída de `openssl rand -hex 32`           |

### 5. Agendar o envio a cada 5 minutos

1. Em **Database → Extensions**, ative `pg_cron` e `pg_net`.
2. No **SQL Editor**, guarde a URL do projeto e o mesmo segredo do passo 4 no Vault. Troque os valores:

   ```sql
   select vault.create_secret('https://SEU-PROJECT-REF.supabase.co', 'mural_project_url');
   select vault.create_secret('O-MESMO-MURAL_PUSH_CRON_SECRET', 'mural_push_cron_secret');
   ```

3. Crie o agendamento:

   ```sql
   select cron.schedule(
     'mural-push',
     '*/5 * * * *',
     $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets
               where name = 'mural_project_url') || '/functions/v1/mural-push',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets
                           where name = 'mural_push_cron_secret')
       ),
       body := '{}'::jsonb,
       timeout_milliseconds := 30000
     );
     $$
   );
   ```

Para parar o agendamento: `select cron.unschedule('mural-push');`.

### 6. Ligar no app

Na hospedagem (Netlify), acrescente a variável abaixo e publique de novo:

```dotenv
VITE_MURAL_PUSH_PUBLIC_KEY=a Public Key do passo 1
```

A chave pública pode ficar no frontend.

### 7. Testar

1. Entre no app e abra **Cópias e ajustes → Lembretes → Ativar lembretes**. Permita as notificações.
2. Toque em **Enviar um teste**. A notificação deve chegar em alguns segundos.
3. Para testar o lembrete diário, escolha um horário alguns minutos à frente. O lembrete chega na primeira execução do agendador depois do horário.
4. Para ver o que foi enviado, abra os logs da função em **Edge Functions → mural-push → Logs**. Procure a linha `mural-push sent`, que mostra quantos foram enviados, quantos falharam e quantos navegadores saíram.

## Como funciona

- O app manda a inscrição com `mural_push_save` e avisa que foi aberto com `mural_push_seen`, uma vez por dia. Quando os horários das sessões mudam, ele os envia com `mural_push_sessions`. Quando o último dia de cuidado da planta muda, ele o envia com `mural_push_garden`.
- A cada 5 minutos, a função chama `mural_push_due`. Essa RPC só pode ser chamada pela função e devolve o que está pendente, já marcando como enviado para não repetir. Depois a função envia as mensagens criptografadas.
- O navegador só deixa pedir a permissão depois de um toque. Por isso o app oferece os lembretes no Início e depois do compromisso, já com tudo marcado. Quem recusa vê o convite só mais uma vez, uma semana depois.
- Uma vez por dia, ao abrir, o app confere se a inscrição ainda vale e a renova. O aviso espera até 4 horas por um celular desligado ou economizando bateria.
- Quando o serviço de push responde que o navegador saiu (404 ou 410), a inscrição é apagada.
- Ao sair da conta ou tocar em **Desativar**, o app apaga a inscrição deste navegador.
