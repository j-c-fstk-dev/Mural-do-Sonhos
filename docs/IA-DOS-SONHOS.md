# Jornada com IA

A Jornada gera sugestões. O plano só muda quando a pessoa confirma **Salvar meu plano**. As respostas e o caderno ficam no navegador. Quando a pessoa pede uma sugestão, a função envia ao provedor as respostas da jornada ou o sonho, a meta, o passo concluído e o tempo disponível. Fotos e páginas não entram na chamada.

## Supabase

1. No **SQL Editor**, execute a migration [202612010001_mural_ai_quota.sql](../supabase/migrations/202612010001_mural_ai_quota.sql). Ela usa a tabela de acesso manual já instalada no projeto e permite até 12 pedidos por conta por dia UTC.
2. Em **Edge Functions → Secrets**, cadastre `MURAL_AI_API_KEY` com a chave do provedor e `MURAL_AI_MODEL` com o identificador do modelo disponível para sua conta. Para um provedor compatível com Chat Completions diferente da OpenAI, cadastre também `MURAL_AI_BASE_URL` com a URL base da API, até o prefixo anterior a `/chat/completions`. Para OpenAI, a URL base já vem definida.
3. No terminal, a partir deste repositório, publique a função com a CLI do Supabase:

   ```bash
   supabase login
   supabase functions deploy mural-plan --project-ref SEU_PROJECT_REF --no-verify-jwt
   ```

   A função confere o JWT da pessoa pelo Supabase Auth antes de consultar a liberação e a cota no banco. A chave do modelo permanece nos Secrets do Supabase. Nenhuma chave do modelo vai para variáveis VITE ou para o Git.

## Netlify

Adicione `VITE_MURAL_AI=on` no escopo **Builds**, inicialmente em **Deploy Previews**. As variáveis de acesso ao Supabase já usadas pelo login devem estar no mesmo contexto, com `VITE_MURAL_ACCESS=on`. Gere um novo build da prévia. A jornada assistida fica desativada nos builds sem essa variável.

## Teste na prévia

1. Entre com uma conta liberada. Em **Metas e passos → Me ajude a montar meu plano**, responda às perguntas. Para testar dois sonhos, escreva que quer viajar com a família e aprender violão. Se a IA pedir para escolher, confirme um e deixe marcado **Guardar as outras ideias em Meus sonhos**.
2. Edite o rascunho, adicione ou exclua uma meta e salve. Confira as metas em **Metas e passos** e o primeiro passo disponível em **Hoje**.
3. Em **Novo sonho**, crie outro plano à mão ou com ajuda da IA. Troque o foco e confirme que **Hoje** mostra os passos do sonho escolhido.
4. Conclua um passo. Se houver outros passos nessa meta, você pode pedir uma sugestão e editar o texto antes de salvar. Se era o último passo, o app oferece voltar às metas.
5. Se a IA estiver indisponível, verifique que as respostas continuam no formulário e que **Montar à mão** abre um rascunho editável.
