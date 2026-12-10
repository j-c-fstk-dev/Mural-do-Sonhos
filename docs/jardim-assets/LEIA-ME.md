# Imagens do jardim feitas no Blender

Este guia diz quais imagens o jardim do Mural dos Sonhos usa, e como cada uma
precisa ser feita, para que o app troque os desenhos de hoje por imagens
renderizadas no Blender.

As imagens de hoje estão em `referencia/`:

- `ref-niveis.png`: o jardim nos três níveis (vaso, canteiro e jardim).
- `ref-plantas.png`: as 4 plantas nas 6 fases.
- `ref-vasos.png`: os 5 vasos.
- `ref-saude.png`: como a planta fica quando falta cuidado.
- `molde-planta-e-vaso-1024x1280.png`: o molde de enquadramento das plantas e
  dos vasos.
- `molde-canteiro-2048x768.png`: o molde do canteiro.

As referências mostram **o que** existe e **onde** fica. O estilo novo é o do
girassol feito no Blender: 3D suave, com cara de massinha e cores quentes. Não
é para copiar o desenho chapado de hoje.

---

## Regras para todas as imagens

1. **PNG com fundo transparente** (RGBA, 8 bits, sRGB). No Blender, ligue
   _Render Properties → Film → Transparent_. Não use fundo de cor nem degradê:
   o app desenha o céu e o chão por trás.
2. **Sem sombra no chão**, a não ser que seja bem suave e esteja dentro da
   imagem, por exemplo com um _Shadow Catcher_. O app já põe uma sombra leve
   embaixo do vaso.
3. **A mesma câmera, a mesma luz e o mesmo enquadramento em todas as plantas e
   em todos os vasos.** Faça uma cena só, com a câmera parada, e troque os
   objetos. Se a câmera muda, a planta "pula" de lugar quando cresce.
4. **Câmera de frente, levemente de cima** (uns 10 a 15 graus), com lente
   longa (85 mm ou mais), ou ortográfica, para a planta não ficar deformada.
5. **Luz suave e quente, vinda de cima e da esquerda**, como no girassol.
   Mantenha o mesmo _View Transform_ em tudo (AgX ou Standard, mas sempre o
   mesmo).
6. **Margem transparente.** Nada encosta na borda da imagem.
7. **Os nomes dos arquivos são exatamente os da lista abaixo**, em minúsculas,
   sem acento e sem espaço.
8. Entregue em PNG, no tamanho pedido. O app converte para um formato mais leve.

---

## 1. Plantas (obrigatório): 24 imagens

Uma imagem para cada planta em cada fase. **Só a planta, sem vaso e sem terra.**

**Tamanho:** 1024 × 1280 px. Siga o molde `molde-planta-e-vaso-1024x1280.png`:

- A **base do caule** fica no **ponto do solo**, em x = 512 e y = 920. É ali
  que a planta sai da terra.
- A planta cresce para cima, dentro do retângulo que vai de (64, 60) a
  (960, 920).
- Embaixo da linha y = 920 não há nada. Ali fica o vaso.
- Use a **mesma escala** em todas as fases. A planta da fase 5 é a mais alta e
  chega perto do topo, por volta de y = 80. As fases menores ficam menores de
  verdade: não amplie nenhuma para preencher o espaço.

**Nomes:** `plantas/<planta>-<fase>.png`, com:

- `<planta>`: `girassol`, `lavanda`, `margarida`, `cacto`;
- `<fase>`: um número de 0 a 5.

Por exemplo: `plantas/girassol-0.png` até `plantas/girassol-5.png`.

| Fase | Nome no app | Altura aproximada (topo da planta) | Como é                                                              |
| ---- | ----------- | ---------------------------------- | ------------------------------------------------------------------- |
| 0    | Semente     | até y ≈ 870                        | Quase nada: a pontinha de um broto, ou uma semente saindo da terra. |
| 1    | Broto       | até y ≈ 780                        | Caule curto com 2 folhinhas.                                        |
| 2    | Mudinha     | até y ≈ 620                        | Caule com 4 a 6 folhas.                                             |
| 3    | Planta      | até y ≈ 420                        | Planta cheia de folhas, ainda sem botão.                            |
| 4    | Com botão   | até y ≈ 200                        | Altura quase final, com um ou mais botões fechados.                 |
| 5    | Florida     | até y ≈ 80                         | Flor aberta. É a fase mais bonita, a do final.                      |

Como cada planta é em cada fase. Veja também `ref-plantas.png`.

- **girassol:** um caule com folhas largas. Na fase 4, um botão verde e
  amarelo. Na fase 5, a flor grande e amarela, com o miolo marrom. O girassol
  que você já fez serve de base para a fase 5.
- **lavanda:** 3 hastes finas, com folhas estreitas de verde acinzentado. Na
  fase 4, as pontas roxas fechadas. Na fase 5, as espigas roxas abertas.
- **margarida:** um caule com folhas pequenas. Na fase 4, um botão verde claro.
  Na fase 5, pétalas brancas com o miolo amarelo.
- **cacto:** na fase 1, só uma bolinha verde. Na fase 2, um gomo. Na fase 3,
  um cacto com 2 braços. Na fase 4, um botão rosa no topo. Na fase 5, uma flor
  rosa aberta no topo. O cacto não tem folhas.

---

## 2. Vasos (obrigatório): 5 imagens

**Só o vaso, com a terra dentro e sem planta.**

**Tamanho:** 1024 × 1280 px. Use **o mesmo molde e a mesma câmera das
plantas**: o app coloca a planta por cima do vaso, e as duas imagens precisam
se encaixar.

- A boca do vaso fica em y ≈ 905, com uns 560 px de largura, e a terra no ponto
  do solo, em (512, 920).
- O fundo do vaso fica em y ≈ 1250.
- Acima de y ≈ 890 não há nada. Ali fica a planta.

**Nomes:** `vasos/<vaso>.png`.

| Arquivo               | Cor e detalhe                                                     | Cores de hoje (só como referência) |
| --------------------- | ----------------------------------------------------------------- | ---------------------------------- |
| `vasos/terracota.png` | Barro alaranjado, o vaso clássico.                                | corpo #c9744f, borda #b0603d       |
| `vasos/azul.png`      | Azul suave, cerâmica.                                             | corpo #7c9bd1, borda #6383bb       |
| `vasos/branco.png`    | Branco quente, cerâmica.                                          | corpo #f5f0e8, borda #e2d9cc       |
| `vasos/listrado.png`  | Creme com listras rosadas. Prêmio de 7 dias de cuidado.           | corpo #f3e6d3, listras #d98a8a     |
| `vasos/dourado.png`   | Dourado brilhante, o mais especial. Prêmio por realizar um sonho. | corpo #e0b84e, borda #c59a2e       |

---

## 3. Canteiro (recomendado): 1 imagem

O canteiro aparece quando a pessoa alcança uma meta grande. É uma caixa
comprida de madeira com terra, e as plantas novas nascem nela. Veja
`ref-niveis.png`, imagens 2 e 3.

**Tamanho:** 2048 × 768 px. Siga o molde `molde-canteiro-2048x768.png`:

- A superfície da terra fica na linha y = 200.
- A caixa vai de x = 40 até x = 2008, com a borda de cima em y ≈ 190 e o fundo
  em y ≈ 720.
- As plantas entram em 4 vagas: x = 424, 824, 1224 e 1624, todas em y = 200.
  O app reaproveita as imagens das plantas, em tamanho menor. Deixe a terra
  livre nesses pontos.

**Nome:** `cenario/canteiro.png`.

---

## 4. Fundos (opcional): 3 imagens

Hoje o app desenha o fundo. Fazer os fundos no Blender deixa tudo com o mesmo
visual.

**Tamanho:** 2560 × 1840 px, sem transparência. É a proporção da cena do app,
320 × 230.

**Sem sol e sem plantas.** O sol fica no app, porque ele perde a cor quando a
planta seca.

| Arquivo                      | Quando aparece               | Como é                                                                      |
| ---------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| `cenario/fundo-vaso.png`     | Começo                       | Céu claro e lilás bem suave, com um chão discreto.                          |
| `cenario/fundo-canteiro.png` | Depois de uma meta grande    | O mesmo céu, com um pouco de chão.                                          |
| `cenario/fundo-jardim.png`   | Depois de um sonho realizado | Céu azul claro, cerca de madeira clara atrás, grama verde e colinas suaves. |

Nas imagens 2 e 3 de `ref-niveis.png`:

- o vaso fica à esquerda, mais ou menos em x = 640 e y = 1200, na imagem de
  2560 px;
- o canteiro fica à direita, de x ≈ 1200 a x ≈ 2480, com a terra em y ≈ 1390.

Deixe essas áreas sem nada que chame atenção.

---

## 5. Borboletas (opcional): 2 imagens

Aparecem depois de 30 dias de cuidado e ficam voando de leve.

- **Tamanho:** 256 × 256 px, com fundo transparente, a borboleta vista de
  frente e as asas abertas.
- **Nomes:** `extras/borboleta-lilas.png` (lilás, #c48ad8) e
  `extras/borboleta-laranja.png` (laranja, #f2a65a).

---

## 6. Planta murcha e seca: não precisa por enquanto

Quando a pessoa fica dias sem cuidar, o app apaga as cores da planta com um
filtro e a inclina um pouco. Veja `ref-saude.png`. Isso funciona com as
imagens novas sem nenhum arquivo a mais.

Se depois vocês quiserem uma planta murcha de verdade, com as folhas caídas, o
nome será `plantas/<planta>-<fase>-murcha.png`. Isso dá mais 24 imagens. Deixe
para depois.

---

## Ordem sugerida de entrega

1. Uma planta completa, de `girassol-0` até `girassol-5`, e o vaso
   `terracota`. Com isso já dá para testar no app.
2. As outras 3 plantas.
3. Os outros 4 vasos.
4. O canteiro.
5. Os fundos e as borboletas, se quiserem.

## Onde colocar

Entregue a pasta com esta estrutura:

```
jardim/
  plantas/girassol-0.png ... cacto-5.png
  vasos/terracota.png ... dourado.png
  cenario/canteiro.png
  cenario/fundo-vaso.png, fundo-canteiro.png, fundo-jardim.png
  extras/borboleta-lilas.png, borboleta-laranja.png
```

O app usa cada imagem que existir e mantém o desenho atual para as que
faltarem. Por isso dá para entregar aos poucos.

## Checklist antes de entregar cada imagem

- [ ] O fundo é transparente. Para conferir, abra a imagem num visualizador
      que mostre o xadrez.
- [ ] O tamanho está exato: 1024 × 1280 para plantas e vasos, 2048 × 768 para
      o canteiro.
- [ ] A base do caule está no ponto (512, 920). Para conferir, coloque o molde
      por cima, com transparência.
- [ ] A câmera, a luz e a escala são as mesmas das outras imagens.
- [ ] O nome do arquivo é igual ao da lista.

## No app

As imagens entregues estão em `public/jardim/`, convertidas para WebP
(plantas e vasos em 640 × 800, canteiro em 1024 × 384, fundos em 1280 × 920).
Para trocar uma imagem, gere o PNG no mesmo molde e converta com o mesmo
tamanho e o mesmo nome. Se uma imagem não carregar, o app volta ao desenho
antigo daquela peça.
