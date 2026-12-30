# Acesso ao Mural pelo Supabase

Esta etapa libera o editor por conta e por data. A autorização é manual durante os testes. Fotos, textos e páginas continuam no IndexedDB do navegador. Contas diferentes no mesmo perfil do navegador veem o mesmo caderno local. Use perfis separados para testar contas em paralelo.

## Criar o projeto

1. No projeto novo, abra **SQL Editor → New query**. Cole e execute todo o arquivo [202611300001_mural_access.sql](../supabase/migrations/202611300001_mural_access.sql). Para esta etapa, basta essa migration. A anterior prepara uma possível sincronização e fica fora do fluxo de acesso.
2. Em **Authentication**, habilite o provedor **Email**, o cadastro de usuários e a confirmação de e-mail. Em **URL Configuration**, coloque a URL do app como **Site URL**. Para começar localmente, use `http://localhost:5173`.
3. Em **Email Templates**, edite **Confirm signup** e **Magic Link**. Nos dois, use o assunto **Seu código do Mural dos Sonhos** e este corpo:

   ```html
   <p>
     Seu código para entrar no Mural dos Sonhos é <strong>{{ .Token }}</strong>.
   </p>
   <p>Digite o código na mesma tela em que você pediu o acesso.</p>
   ```

4. Para um teste fechado, o SMTP padrão envia apenas para endereços autorizados da equipe do projeto. Para testar com outras pessoas, configure **Custom SMTP** em Authentication com seu provedor de envio e um remetente verificado. O campo do app aceita códigos de seis a oito dígitos. Se ajustar o tempo de validade, use 600 segundos para começar.
5. Em **Connect** ou **Settings → API Keys**, copie a URL do projeto e a chave **Publishable**. No repositório, copie `.env.example` para `.env.local` e preencha:

   ```dotenv
   VITE_MURAL_ACCESS=on
   VITE_SUPABASE_URL=https://SEU-PROJECT-REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   As variáveis `VITE_` entram no JavaScript público. Use somente a chave publishable. Guarde chaves secretas, service role e credenciais SMTP fora do frontend. Rode `npm ci` e `npm run dev`. Para testar o PWA instalado, use uma prévia HTTPS ou rode `npm run build` e `npm run preview` em localhost. Configure as mesmas variáveis antes do build da prévia.

## Liberar sua conta de teste

Entre no app e confirme o código. A tela **Minha assinatura** informa que a edição está bloqueada até receber autorização. No **SQL Editor**, execute com o endereço da conta que acabou de entrar:

```sql
insert into mural_private.manual_access (user_id, valid_until)
select id, now() + interval '7 days'
from auth.users
where lower(email) = lower('seu-email@exemplo.com')
  and email_confirmed_at is not null
on conflict (user_id) do update
set valid_until = excluded.valid_until
returning user_id, valid_until;
```

Se o SQL retornar zero linhas, confira o endereço e termine a confirmação por código. No app, clique em **Verificar acesso**.

Para testar o bloqueio, expire o acesso e clique novamente em **Verificar acesso**:

```sql
update mural_private.manual_access
set valid_until = now()
where user_id = (
  select id from auth.users where lower(email) = lower('seu-email@exemplo.com')
)
returning user_id, valid_until;
```

Com uma validação online recente, a edição pode continuar offline por até 24 horas, limitada à data liberada. A autorização local é uma conveniência do PWA e pode ser contornada por quem controla o navegador. Ao perder acesso, a tela permite visualizar cada página e baixar o PNG de cada página e o backup completo. Sair da conta encerra a edição e preserva os arquivos locais.

O acesso fica desligado por padrão em builds sem essas variáveis. Use a configuração de teste em uma prévia antes de habilitar a exigência de login no endereço público. Para vender o acesso pela Hotmart, veja docs/VENDA.md.

## Lembretes

Para enviar lembretes por notificação, siga [LEMBRETES.md](LEMBRETES.md).

## Cópia na nuvem

Para que a pessoa recupere o plano em outro aparelho, execute no **SQL Editor** o arquivo [202612090001_mural_cloud.sql](../supabase/migrations/202612090001_mural_cloud.sql). Para permitir também o mural e as fotos, execute depois [202612100001_mural_photos.sql](../supabase/migrations/202612100001_mural_photos.sql). Ele cria o bucket privado `mural-photos` e as regras de acesso. Com as fotos ligadas, as fotos do diário vão para o mesmo bucket, junto com as do mural, sem nenhuma configuração a mais. Não há função nova para publicar, e os dois arquivos podem ser executados de novo sem problema.

O app continua guardando tudo no aparelho. A nuvem é uma cópia, que a pessoa liga em **Cópias e ajustes → Cópia na nuvem**:

- **Plano**: sonho, metas, passos, sessões, revisões e o caminho da jornada, guardados alguns segundos depois de cada mudança. Cada conta tem uma cópia, de até 5 MB. Um plano comum ocupa poucos KB.
- **Mural e fotos** (opcional, desligado por padrão): em **Guardar também o mural e as fotos**, as páginas, os recortes, as figurinhas e os textos vão junto com o plano. Cada foto da galeria e cada estampa importada vira um arquivo em `mural-photos/<id da conta>/<id da foto>`. Só sobem as fotos que ainda não estão lá, e as que saíram do mural são apagadas da nuvem. As fotos já são comprimidas pelo app (até 1600 px, cerca de 300 KB cada).
- **Tirar as fotos da nuvem** apaga o mural e as fotos da nuvem e mantém tudo no aparelho.
- Em outro aparelho, **Restaurar neste aparelho** baixa as fotos que faltam antes de mudar qualquer coisa. Se a cópia tem o mural e o aparelho tem um mural próprio que não está na nuvem, o app pergunta antes de trocar.
- Se o plano ou o mural mudou em dois aparelhos, o app pergunta qual versão manter, em vez de sobrescrever.
- **Apagar da nuvem** remove a cópia e as fotos; os outros aparelhos param de guardar ao perceber. Sair da conta só desliga a cópia neste aparelho.
- Só quem tem acesso ativo consegue guardar e enviar fotos. Ler, restaurar e apagar continuam liberados para a própria conta.
- Cada pessoa só alcança a própria pasta do bucket. Se você apagar uma conta em **Authentication**, apague também a pasta dela em **Storage → mural-photos**.

Espaço: o plano grátis do Supabase tem 1 GB de arquivos e 5 GB de tráfego por mês, o que cobre umas 40 a 60 pessoas com mural completo. O Pro inclui 100 GB de arquivos e 250 GB de tráfego.

## Erros e sugestões

Para receber as mensagens da tela **Erros e sugestões**, execute no **SQL Editor** o arquivo [202612300001_mural_feedback.sql](../supabase/migrations/202612300001_mural_feedback.sql). Ele pode ser executado de novo sem problema. Antes disso, a tela avisa que não foi possível enviar e mostra o e-mail de contato.

Para ler as mensagens, abra **Table Editor**, troque o schema de `public` para `mural_private` e abra a tabela `feedback`. Marque `resolved` quando resolver uma. Cada conta pode enviar até 10 mensagens em 24 horas, e só contas com acesso ativo enviam.

### Aviso por e-mail

Para receber um e-mail a cada mensagem nova, pelo Resend:

1. No Resend, em **API Keys → Create API key**, crie uma chave com a permissão **Sending access**.
2. No **SQL Editor**, guarde a chave e os endereços no Vault. O remetente precisa ser do domínio verificado no Resend:

   ```sql
   select vault.create_secret('re_SUA_CHAVE', 'mural_resend_key');
   select vault.create_secret('avisos@SEU-DOMINIO', 'mural_feedback_from');
   select vault.create_secret('SEU-EMAIL', 'mural_feedback_to');
   ```

3. Execute o arquivo [202612300002_mural_feedback_email.sql](../supabase/migrations/202612300002_mural_feedback_email.sql). Ele pode ser executado de novo sem problema.
4. Envie uma mensagem pelo app. **Responder** no e-mail escreve direto para a pessoa.

Se o e-mail não chegar, execute esta consulta. Ela mostra onde o caminho parou, sem expor a chave. As respostas do Resend ficam guardadas por poucas horas, então envie uma mensagem de teste antes (200 é enviado):

```sql
select '1. mensagens salvas' as item, count(*) || ', última em ' || coalesce(max(created_at)::text, 'nunca') as resultado
from mural_private.feedback
union all
select '2. aviso instalado', case when exists (
  select 1 from pg_trigger where tgname = 'feedback_email' and tgenabled <> 'D') then 'sim' else 'NÃO' end
union all
select '3. ' || n.name, case
    when s.decrypted_secret is null then 'FALTANDO'
    when s.decrypted_secret ~ 'SUA_CHAVE|SEU-' then 'ainda com o texto de exemplo'
    when n.name = 'mural_resend_key' then case when btrim(s.decrypted_secret) like 're\_%' then 'ok' else 'não começa com re_' end
    when btrim(s.decrypted_secret) ~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$' then 'ok, domínio ' || split_part(btrim(s.decrypted_secret), '@', 2)
    else 'não parece um e-mail' end
from (values ('mural_resend_key'), ('mural_feedback_from'), ('mural_feedback_to')) as n(name)
left join vault.decrypted_secrets as s on s.name = n.name
union all
(select '4. resposta do Resend, ' || created::text, coalesce(status_code::text, 'sem resposta') || ' ' || coalesce(content, error_msg, '')
 from net._http_response where content is null or content not like '{"sent"%' order by created desc limit 5)
order by item;
```

Para trocar um valor guardado: `select vault.update_secret((select id from vault.secrets where name = 'mural_feedback_to'), 'NOVO-EMAIL');`. Uma falha no aviso não impede a mensagem de ser salva na tabela.
