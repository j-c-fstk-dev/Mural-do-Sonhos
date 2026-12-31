# Jornada com IA

A pessoa responde a seis perguntas e a IA escreve o caminho inteiro até o sonho: etapas, cada uma com seus passos. O caminho só vira trilha depois que a pessoa revisa e faz o compromisso. As respostas e o caderno ficam no navegador. A função envia ao provedor só o que cada pedido precisa: as respostas da entrevista ou o sonho, a etapa, os passos feitos com o **Como foi** e o tempo disponível. Fotos e páginas não entram na chamada.

| Pedido (`mode`) | Quando                                          | Resposta                           |
| --------------- | ----------------------------------------------- | ---------------------------------- |
| `trail`         | Fim da entrevista ou **Pedir uma mudança à IA** | O caminho inteiro, ou uma pergunta |
| `more`          | A pessoa diz que ainda não conquistou a etapa   | Novos passos para a etapa          |
| `stage`         | **Nova etapa**, contando o que falta            | Uma etapa com passos               |
| `how`           | **Está difícil?** ou um passo sem instruções    | O passo explicado ou menor         |

Os pedidos antigos (`plan` e `step`) continuam funcionando para quem ainda não atualizou o app.

## Supabase

1. No **SQL Editor**, execute a migration [202612010001_mural_ai_quota.sql](../supabase/migrations/202612010001_mural_ai_quota.sql). Ela usa a tabela de acesso manual já instalada no projeto e permite até 12 pedidos por conta por dia UTC. Depois, execute a [202612310001_mural_ai_refund.sql](../supabase/migrations/202612310001_mural_ai_refund.sql): com ela, um pedido que a IA não respondeu volta para o limite do dia (até 12 vezes por dia).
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

**Reserva gratuita (opcional).** Com outro provedor principal, cadastre `MURAL_AI_ZAI_FALLBACK_API_KEY` com uma chave da Z.AI. Se o provedor principal falhar ou responder fora do formato, a função tenta o `glm-4.7-flash`. Para outro modelo da Z.AI, use `MURAL_AI_ZAI_FALLBACK_MODEL`. As tentativas dividem cerca de 55 segundos, com pelo menos 20 segundos guardados para a reserva (no caminho inteiro, 135 e 55 segundos), e contam como um único pedido da cota. Nos logs da função (**Edge Functions → mural-plan → Logs**), `mural-plan upstream` mostra o erro de cada provedor e `mural-plan no fallback` avisa que a chave da reserva não está cadastrada.

Enquanto a IA escreve o caminho, o app mostra **Preparando o seu caminho**. Nos outros pedidos, mostra “A IA está preparando a sugestão”. Depois de 12 segundos, avisa que a IA pode estar sobrecarregada e levar até um minuto.

**Serviço sobrecarregado.** Se o provedor responde 429 ou 5xx, não conecta ou demora demais, a função espera um pouco e tenta de novo, dentro do mesmo tempo: uma vez quando há reserva, até duas quando não há. Se nada funcionar, o pedido não conta no limite do dia.

**Raciocínio (thinking).** O pensamento do modelo conta no limite da resposta: 9000 tokens no caminho inteiro e 2000 nos outros pedidos. A função usa um nível baixo nos modelos Gemini 3 ou mais novos e um orçamento pequeno no Gemini 2.5. Ela desliga o pensamento no GLM-4.7 e no Claude Haiku.

### Usar o Claude Haiku (Anthropic)

1. Crie uma conta em **platform.claude.com** (Claude Console). Essa conta é separada da assinatura do claude.ai. Os planos Pro e Max não incluem uso da API.
2. Em **Billing**, compre créditos pré-pagos. O valor mínimo é pequeno. Deixe a **recarga automática desligada**: quando os créditos acabam, a API recusa os pedidos e não gera cobrança extra.
3. Em **Limits**, defina um limite de gasto mensal menor que o crédito comprado.
4. Em **API Keys**, crie uma chave só para o Mural (por exemplo, `mural-plan`) e cole em `MURAL_AI_API_KEY` nos Secrets do Supabase. A chave aparece uma vez. Não envie a chave por chat nem a coloque no Git.

Com `claude-haiku-5-5`, a função desliga o raciocínio estendido (thinking). Assim a resposta inteira cabe no limite e o custo fica menor. Quando os créditos acabam, a pessoa vê a mensagem de IA indisponível e pode montar o plano à mão.

## Como a IA divide o sonho

O número de etapas e passos depende do tamanho do sonho: um sonho pequeno tem poucas etapas curtas, um sonho grande tem mais. Cada passo traz como fazer, uma dica e o tempo. Cada etapa traz perguntas de conferência. A IA pode fazer uma única pergunta à pessoa antes de escrever.

No fim de uma etapa, a pessoa responde às perguntas. Se ainda não conquistou, a IA recebe as respostas, o que falta e os passos já feitos, e sugere novos. A função recusa passos que repetem os que já estão na etapa e pede outros uma vez.

O arquivo [index.ts independente](supabase-dashboard/index.ts) é gerado a partir de `supabase/functions`. Depois de mudar a função, rode `npm run build:dashboard`. O teste `npm test` falha se a cópia estiver desatualizada.

## Banco de caminhos prontos

Os caminhos prontos ficam em `src/caminhos`, em arquivos de texto, um por grupo (saúde, mente, dinheiro, trabalho, negócios, estudos, relações e vida). Qualquer pessoa pode ler e corrigir. As fontes ficam em `fontes.txt`.

```
= agua | Beber mais água
serve: para quem o caminho serve, em uma linha (a IA escolhe por ela)
busca: frases que as pessoas escrevem, separadas por vírgula
fontes: códigos de fontes.txt
cuidado: aviso de segurança (opcional)
+ Etapa | como saber que conseguiu | pergunta? | pergunta?
- Passo | minutos | instrução / instrução | dica
- Passo de vários dias | minutos x7 | instrução / instrução | dica
```

Em `10 x7`, o passo leva 10 minutos por dia e é marcado em 7 dias.

1. O app procura, no sonho escrito, as frases de `busca` e separa até 3 caminhos.
2. Se não tiver certeza, a IA escolhe na lista, pelo título e pela linha `serve` (conta um pedido do limite do dia).
3. A IA recebe esses caminhos com as respostas e adapta: mantém, ajusta ou ignora se nenhum servir.
4. Se a IA falhar, a pessoa pode usar o caminho pronto. Ele também aparece para quem monta sem a IA.

O aviso `cuidado` e as fontes são mostrados como estão no arquivo, nunca escritos pela IA. `npm test` confere o formato, os limites e se cada caminho é encontrado.

O app só tem certeza quando as frases de `busca` cobrem mais da metade do que a pessoa escreveu e nenhuma outra palavra é assunto de outro caminho. Uma palavra solta, como “festa”, não decide.

### Mapa dos modelos de negócio

Nichos diferentes podem seguir o mesmo modelo. A IA parte do modelo e troca o que é do nicho.

| Modelo                   | Caminho                          | Exemplos                             | O que muda                |
| ------------------------ | -------------------------------- | ------------------------------------ | ------------------------- |
| Por encomenda            | `por-encomenda`, `vender-comida` | balões, bolos, costura, móveis       | agenda, sinal e prazo     |
| Revenda                  | `revenda`, `loja-online`         | brechó, cosméticos, importados       | fornecedor e estoque      |
| Aluguel                  | `alugar`                         | kits de festa, brinquedos, temporada | contrato e conservação    |
| Serviço para pessoas     | `autonomo`                       | manicure, aulas, mentoria            | horários e indicação      |
| Serviço para empresas    | `servico-empresas`               | agência, tráfego, sites              | proposta e contrato       |
| Produto digital          | `produto-digital`                | curso, e-book, planilha              | pré-venda e página        |
| Aplicativo ou assinatura | `aplicativo`                     | app, jogo, clube                     | teste simples e quem fica |
| Indicação e conteúdo     | `afiliado`, `redes-sociais`      | links, vídeos, podcast               | confiança e público       |
| Ponto físico             | `ponto-fisico`                   | pet shop, salão, cafeteria           | contas, licenças e lugar  |

Em todos se repetem: ouvir clientes, testar pequeno, pôr preço, vender para poucos, organizar as contas e vender com constância. `abrir-negocio` guarda essa parte comum para quando o modelo não está claro.

### Sonhos que não estão no banco

Antes de escrever, a IA analisa o sonho: o tipo (negócio, habilidade, hábito, conquista, evento, obra, seleção, relação ou mudança), o que ele tem em comum com os outros do tipo e o que é só dele. Cada tipo tem uma sequência de base em `prompts.ts`. A análise vem na resposta em `analysis`, mas o app não mostra nem guarda.

Mudar ou acrescentar caminhos só pede uma nova publicação do app; a função `mural-plan` não muda.

## Netlify

Adicione `VITE_MURAL_AI=on` no escopo **Builds**, inicialmente em **Deploy Previews**. As variáveis de acesso ao Supabase já usadas pelo login devem estar no mesmo contexto, com `VITE_MURAL_ACCESS=on`. Gere um novo build da prévia. A jornada assistida fica desativada nos builds sem essa variável.

## Teste na prévia

1. Entre com uma conta liberada. Em **Planejar novo sonho**, responda às perguntas. Teste um sonho pequeno e um grande e compare o número de etapas.
2. Revise o caminho, mude um passo e toque em **É esse o meu caminho**. Segure o botão do compromisso.
3. Na trilha, toque no passo de agora e confira as instruções e a dica. Em **Início**, confira que o mesmo passo aparece.
4. Faça todos os passos da etapa e responda **Ainda não**. Peça os próximos passos e coloque na trilha.
5. Se a IA estiver indisponível, verifique que as respostas continuam no formulário e que **Montar à mão** abre um caminho editável.

A atualização usa os mesmos Secrets e a mesma cota.

## Passos de vários dias e sessões

Em **Dias para completar**, ao criar um passo ou ao abrir ele na trilha:

- **1 a 90 dias**: o passo termina depois desse número de marcações, e o círculo em volta da bolinha enche a cada uma.
- **Todo dia** ou **Semanal** (dias da semana escolhidos): o passo vira sessão. Não tem fim, não conta para concluir a etapa e aparece no **Início**. Com horário, entra nos lembretes. Termina em ⋯ → **Encerrar sessão**.

## Rotinas com várias sessões

Nas opções de uma etapa, use **Planejar sessões** para escolher a atividade, a duração por sessão e os dias. A rotina também aparece no **Início** quando o sonho está em foco. Registre cada data como feita, parcial ou não feita, com minutos e uma nota opcional. Um registro parcial fica no histórico sem contar como sessão feita. Corrigir um registro atualiza aquela data.

Quando tiver registrado todos os dias ou passar a última data, abra **Revisar período**. Compare o que fez com o combinado, escreva uma observação e escolha **Manter**, **Ajustar** ou **Aumentar**. Revise os dias e a duração antes de salvar. O período anterior fica no histórico da etapa e o novo começa com os registros vazios. A etapa ainda pede sua confirmação para ser marcada como conquistada.

As sessões são salvas no caderno local e entram na cópia completa. Elas usam os mesmos Secrets e a mesma configuração do Supabase.

## Melhorar o caminho

Se o caminho não servir, abra **Pedir uma mudança à IA**, explique o que precisa mudar e peça de novo. Tudo pode ser editado antes e depois do compromisso. Para recomeçar um sonho, use **Refazer o caminho** no menu dele: o que já foi feito continua na trilha.

## Relatórios de progresso

No **Início**, veja os passos concluídos, as etapas conquistadas e as sessões registradas no dia. Em **Minha semana**, veja os registros da semana do sonho em foco. As anotações de cada passo entram junto com o título da etapa.

Ao clicar em **Gerar relatório com IA**, o app envia ao provedor as anotações e os registros recentes do período e as etapas daquele sonho. O resumo do dia aparece na tela. Na semana, você pode usar a sugestão como rascunho, editar e salvar. Cada geração usa uma solicitação da cota diária compartilhada.
