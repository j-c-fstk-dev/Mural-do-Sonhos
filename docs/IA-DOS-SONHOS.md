# Jornada com IA

A Jornada gera sugestões. O plano só muda quando a pessoa confirma **Salvar meu plano**. As respostas e o caderno ficam no navegador. Quando a pessoa pede uma sugestão, a função envia ao provedor as respostas da jornada ou o sonho, a meta, o passo concluído e o tempo disponível. Fotos e páginas não entram na chamada.

## Supabase

1. No **SQL Editor**, execute a migration [202612010001_mural_ai_quota.sql](../supabase/migrations/202612010001_mural_ai_quota.sql). Ela usa a tabela de acesso manual já instalada no projeto e permite até 12 pedidos por conta por dia UTC.
2. Em **Edge Functions → Secrets**, cadastre as três variáveis da tabela abaixo. Use as credenciais de um provedor por vez.
3. Pelo navegador, abra **Edge Functions → mural-plan → Code**, substitua o `index.ts` inteiro pelo [arquivo pronto para colar](supabase-dashboard/index.ts) e publique. Para o primeiro deploy, use **Deploy a new function → Via Editor** e o nome `mural-plan`. Em **Details**, desative a verificação legada de JWT dessa função. O código valida a sessão antes de chamar a IA.

   Se preferir usar a CLI do Supabase:

   ```bash
   supabase login
   supabase functions deploy mural-plan --project-ref SEU_PROJECT_REF --no-verify-jwt
   ```

   A função confere o JWT da pessoa pelo Supabase Auth antes de consultar a liberação e a cota no banco. A chave do modelo permanece nos Secrets do Supabase. Nenhuma chave do modelo vai para variáveis VITE ou para o Git.

## Escolher o provedor

| Secret              | Z.AI            | Gemini                    | OpenAI                  | Anthropic           |
| ------------------- | --------------- | ------------------------- | ----------------------- | ------------------- |
| `MURAL_AI_PROVIDER` | `zai`           | `gemini`                  | `openai`                | `anthropic`         |
| `MURAL_AI_MODEL`    | `glm-4.7-flash` | Modelo Flash do Gemini    | `gpt-4.1-mini`          | `claude-haiku-5-5`  |
| `MURAL_AI_API_KEY`  | Chave da Z.AI   | Chave do Google AI Studio | Chave do projeto OpenAI | Chave da Claude API |

A Z.AI usa a API padrão em `api.z.ai/api/paas/v4`. Confirme que o Flash está disponível na conta. A Anthropic usa a API nativa Messages. O Gemini usa a API `generateContent`. Para os presets, deixe `MURAL_AI_BASE_URL` ausente. Se já cadastrou essa variável, remova-a antes de selecionar OpenAI. A troca é manual nos Secrets, sem build novo no Netlify. Não há fallback automático para um modelo pago.

**Reserva gratuita (opcional).** Com outro provedor principal, cadastre `MURAL_AI_ZAI_FALLBACK_API_KEY` com uma chave da Z.AI. Se o provedor principal falhar ou responder fora do formato, a função tenta o `glm-4.7-flash`. Para outro modelo da Z.AI, use `MURAL_AI_ZAI_FALLBACK_MODEL`. As tentativas dividem cerca de 55 segundos, com pelo menos 20 segundos guardados para a reserva, e contam como um único pedido da cota. Nos logs da função (**Edge Functions → mural-plan → Logs**), `mural-plan upstream` mostra o erro de cada provedor e `mural-plan no fallback` avisa que a chave da reserva não está cadastrada.

Enquanto a IA trabalha, o app mostra “A IA está preparando a sugestão”. Depois de 12 segundos, avisa que pode tentar outra IA e levar até um minuto.

**Raciocínio (thinking).** O pensamento do modelo conta no limite de 2000 tokens da resposta. A função usa um nível baixo nos modelos Gemini 3 ou mais novos e um orçamento pequeno no Gemini 2.5. Ela desliga o pensamento no GLM-4.7 e no Claude Haiku.

### Usar o Claude Haiku (Anthropic)

1. Crie uma conta em **platform.claude.com** (Claude Console). Essa conta é separada da assinatura do claude.ai. Os planos Pro e Max não incluem uso da API.
2. Em **Billing**, compre créditos pré-pagos. O valor mínimo é pequeno. Deixe a **recarga automática desligada**: quando os créditos acabam, a API recusa os pedidos e não gera cobrança extra.
3. Em **Limits**, defina um limite de gasto mensal menor que o crédito comprado.
4. Em **API Keys**, crie uma chave só para o Mural (por exemplo, `mural-plan`) e cole em `MURAL_AI_API_KEY` nos Secrets do Supabase. A chave aparece uma vez. Não envie a chave por chat nem a coloque no Git.

Com `claude-haiku-5-5`, a função desliga o raciocínio estendido (thinking). Assim a resposta inteira cabe no limite e o custo fica menor. Quando os créditos acabam, a pessoa vê a mensagem de IA indisponível e pode montar o plano à mão.

## Como a IA escolhe o próximo passo

Quando a pessoa conclui um passo e pede uma sugestão, o app envia cada passo feito da meta com a data e o texto de **Como foi**. O modelo escreve primeiro o que as provas mostram e o que falta para o critério. Depois escolhe uma de três respostas:

- **Passo:** uma ação nova, que cabe no tempo disponível.
- **Meta alcançada:** o app mostra “Parece que você já alcançou esta meta” e a explicação. A pessoa confirma ou responde **Ainda não**. Depois de confirmar, o app convida a criar a próxima meta pequena.
- **Pergunta:** quando falta um fato que só a pessoa sabe, como “Em 02/12 você conseguiu?”. A resposta fica guardada em **Como foi**, e o app pede a sugestão de novo, desta vez sem permitir outra pergunta.

A função recusa um passo que repete ou reformula outro da meta. Ela também recusa um segundo passo seguido de anotar ou conferir. Nesses casos, pede uma nova resposta ao modelo uma vez, explicando o problema. Se o modelo insistir em anotar, a função pergunta à pessoa se o critério já aconteceu.

O arquivo [index.ts independente](supabase-dashboard/index.ts) é gerado a partir de `supabase/functions`. Depois de mudar a função, rode `npm run build:dashboard`. O teste `npm test` falha se a cópia estiver desatualizada.

## Netlify

Adicione `VITE_MURAL_AI=on` no escopo **Builds**, inicialmente em **Deploy Previews**. As variáveis de acesso ao Supabase já usadas pelo login devem estar no mesmo contexto, com `VITE_MURAL_ACCESS=on`. Gere um novo build da prévia. A jornada assistida fica desativada nos builds sem essa variável.

## Teste na prévia

1. Entre com uma conta liberada. Em **Metas e passos → Me ajude a montar meu plano**, responda às perguntas. Para testar dois sonhos, escreva que quer viajar com a família e aprender violão. Se a IA pedir para escolher, confirme um e deixe marcado **Guardar as outras ideias em Meus sonhos**.
2. Edite o rascunho e salve. Em **Metas e passos**, a meta pequena aparece dentro da meta maior. Em **Hoje**, escolha a primeira tarefa.
3. Em **Novo sonho**, crie outro plano à mão ou com ajuda da IA. Troque o foco e confirme que **Hoje** mostra os passos do sonho escolhido.
4. Conclua a última tarefa e confira que a meta segue aberta. Confirme que alcançou o resultado para receber o convite de criar a próxima meta. Você também pode pedir uma sugestão e editá-la antes de salvar.
5. Se a IA estiver indisponível, verifique que as respostas continuam no formulário e que **Montar à mão** abre um rascunho editável.

## Testar uma meta que evolui

1. Em uma meta pequena, preencha **Como vou saber que consegui?**. Exemplo: “Registrar três sessões nesta semana”.
2. Conclua a primeira tarefa e preencha **Como foi?**. Exemplo: “Consegui 90 minutos e o celular me distraiu”. Para guardar a nota sem avançar, use **Salvar registro e sair**.
3. Se já houver um passo pendente nessa meta, o app oferece escolhê-lo para hoje. Quando a lista não tiver pendências, peça um próximo passo. A IA recebe o critério, as tarefas recentes e a anotação, e o app bloqueia sugestões que repetem o texto de uma tarefa.
4. Compare o resultado real com o critério antes de confirmar que a meta foi alcançada. A contagem de tarefas serve para acompanhar o trabalho feito.

A atualização usa os mesmos Secrets e a mesma cota. Atualize o [index.ts independente](supabase-dashboard/index.ts) no painel do Supabase e teste na prévia que contém o novo formulário. Os campos novos ficam no caderno local.

## Rotinas com várias sessões

Em uma meta pequena, use **Planejar sessões** para escolher a atividade, a duração por sessão e os dias. A rotina também aparece em **Hoje** quando o sonho está em foco. Registre cada data como feita, parcial ou não feita, com minutos e uma nota opcional. Um registro parcial fica no histórico sem contar como sessão feita. Corrigir um registro atualiza aquela data.

Quando tiver registrado todos os dias ou passar a última data, abra **Revisar período**. Compare o que fez com o combinado, escreva uma observação e escolha **Manter**, **Ajustar** ou **Aumentar**. Revise os dias e a duração antes de salvar. O período anterior fica no histórico da meta e o novo começa com os registros vazios. A meta ainda pede sua confirmação para ser marcada como alcançada.

As sessões são salvas no caderno local e entram na cópia completa. Elas usam os mesmos Secrets e a mesma configuração do Supabase.

## Melhorar uma sugestão

Na última pergunta da Jornada, descreva o que quer conseguir primeiro. Se o rascunho não servir, explique o que precisa mudar e clique em **Refazer sugestão**. O novo rascunho pode ser editado antes de salvar.

Ao sugerir o próximo passo, a IA recebe também até cinco anotações anteriores daquela meta. O app bloqueia tarefas com texto muito parecido. A comparação usa palavras em comum, por isso pode deixar passar reformulações mais distantes.

## Relatórios de progresso

Em **Hoje**, veja os passos concluídos, as metas alcançadas e as sessões registradas no dia. Em **Minha semana**, veja os registros da semana do sonho em foco. As anotações de cada passo entram junto com o título da meta.

Ao clicar em **Gerar relatório com IA**, o app envia ao provedor as anotações e os registros recentes do período e as metas daquele sonho. O resumo do dia aparece na tela. Na semana, você pode usar a sugestão como rascunho, editar e salvar. Cada geração usa uma solicitação da cota diária compartilhada.

Para habilitar o relatório e a sugestão do primeiro passo de uma meta pequena, publique o [index.ts independente](supabase-dashboard/index.ts) no editor da função `mural-plan`. A atualização usa os Secrets e a cota existentes.
