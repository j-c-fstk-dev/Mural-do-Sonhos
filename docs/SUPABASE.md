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

O acesso fica desligado por padrão em builds sem essas variáveis. Use a configuração de teste em uma prévia antes de habilitar a exigência de login no endereço público. A integração com os eventos da Hotmart fica para uma etapa posterior.

## Lembretes

Para enviar lembretes por notificação, siga [LEMBRETES.md](LEMBRETES.md).

## Cópia do plano na nuvem

Para que a pessoa recupere o plano em outro aparelho, execute no **SQL Editor** o arquivo [202612090001_mural_cloud.sql](../supabase/migrations/202612090001_mural_cloud.sql). Não há função nova para publicar.

Em **Configurações**, quem tem conta vê **Cópia do plano na nuvem**. Ao ativar, o app guarda o sonho, as metas, os passos, as sessões, as revisões e o caminho da jornada, alguns segundos depois de cada mudança. O mural, as páginas e as fotos continuam só no aparelho: para eles, use o backup completo.

- Cada conta tem uma cópia, de até 2 MB. Um plano comum ocupa poucos KB.
- Em outro aparelho, a tela oferece **Restaurar neste aparelho**. Os cartões do mural desse aparelho passam a apontar para o sonho restaurado.
- Se o plano mudou em dois aparelhos, o app pergunta qual versão manter, em vez de sobrescrever.
- **Apagar da nuvem** remove a cópia; os outros aparelhos param de guardar ao perceber. Sair da conta só desliga a cópia neste aparelho.
- Só quem tem acesso ativo consegue guardar. Ler e apagar continuam liberados para a própria conta.
