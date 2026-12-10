# Pedido 3: horta, enfeites, abelha e plantas novas

Este pedido continua os anteriores (`LEIA-ME.md` e `PEDIDO-2.md`). Valem as
mesmas regras de sempre:

- estilo de massinha;
- luz quente vinda de cima e da esquerda;
- PNG sRGB;
- fundo transparente, menos nos fundos de cenário;
- nomes exatamente como estão aqui.

São 4 partes, em ordem de prioridade.

**Muito importante:** enfeites, abelha e plantas usam **a mesma câmera e a
mesma escala das plantas**: câmera ortográfica, inclinada 12°, com 200 px por
unidade de cena. Assim um gnomo fica do tamanho certo ao lado de uma flor.

---

## 1. Horta no chão com 9 vagas (o próximo nível do jardim)

Depois do jardim, a pessoa ganha uma **horta no chão**: um canteiro de terra
direto no gramado, com 9 lugares para plantar, em 3 fileiras de 3. É a área
maior do jardim, onde a coleção de plantas cresce.

### 1a. A horta: `cenario/horta.png`

- **Tamanho:** 2048 × 1024 px, com fundo transparente.
- **O que é:** um canteiro de terra fofa, retangular, visto de cima em
  diagonal. Use uma **câmera inclinada uns 30°**, mais do que a das plantas,
  para ver as 3 fileiras. Ele tem uma borda baixa de pedrinhas, ou de tijolinhos
  ou toras, e 9 covinhas marcadas na terra, onde as plantas vão nascer.
- **Perspectiva:** a fileira de trás fica mais estreita e mais alta na imagem.
  A da frente fica mais larga e mais baixa.
- **Onde fica:** a horta ocupa mais ou menos de x = 200 a x = 1848 e de
  y = 420 a y = 980.
- **As 9 vagas** são o centro de cada covinha, no ponto onde a planta sai da
  terra. Use estas posições, ou o mais perto possível delas:

| Fileira | Vagas (x, y) | Escala da planta |
|---|---|---|
| Trás | (690, 540) · (1024, 540) · (1358, 540) | 0,72 |
| Meio | (610, 690) · (1024, 690) · (1438, 690) | 0,86 |
| Frente | (520, 860) · (1024, 860) · (1528, 860) | 1,00 |

A escala diz o tamanho das plantas em cada fileira, por causa da distância.
O app desenha as plantas de hoje, que são vistas de frente, por cima das
covinhas, menores atrás e maiores na frente.

- **Entregue também `cenario/horta.json`**, com as posições e as escalas que
  você usou de verdade, assim:

```json
{
  "vagas": [
    { "x": 690, "y": 540, "escala": 0.72 },
    { "x": 1024, "y": 540, "escala": 0.72 }
  ]
}
```

Liste as 9 vagas, da fileira de trás para a da frente e da esquerda para a
direita.

### 1b. O fundo da horta: `cenario/fundo-horta.png`

- **Tamanho:** 2560 × 1840 px, sem transparência.
- **O que é:** a continuação do `fundo-jardim`: o mesmo céu azul claro, mais
  gramado e a cerca mais ao fundo e menor, porque o jardim ficou maior. Pode ter
  um caminhozinho de pedras no gramado, bem discreto.
- **Sem sol, sem plantas, sem vaso e sem canteiro.**
- Deixe o meio e a parte de baixo, de y ≈ 900 a y ≈ 1800, com grama lisa: a
  horta vai ficar ali.

### Prévia (só para conferir)

Uma montagem com o fundo, a horta e algumas plantas de hoje (por exemplo
`girassol-5`, `lavanda-3` e `cacto-1`) nas vagas, na escala da tabela. O app
não usa esse arquivo.

---

## 2. Enfeites e a casinha de abelhas

Os enfeites são prêmios de constância e de conquistas. A pessoa coloca cada
um no jardim.

**Para cada enfeite:**

- **Tamanho:** 1024 × 1280 px, com fundo transparente. É o mesmo molde das
  plantas: `referencia/molde-planta-e-vaso-1024x1280.png`.
- **O ponto do chão** fica em **(512, 920)**: é onde o enfeite toca o chão.
- Use a mesma câmera e a mesma escala das plantas.
- Coloque uma sombrinha bem suave e curta embaixo, dentro da imagem, porque os
  enfeites ficam na grama.

| Arquivo | O que é | Altura (topo em y ≈) |
|---|---|---|
| `enfeites/sapinho.png` | Um sapinho verde sentado e simpático, com olhos grandes e as bochechas rosadas. | 800 |
| `enfeites/gnomo.png` | Um gnomo de jardim com gorro vermelho, barba branca, roupa azul e botas marrons, segurando uma pá pequena ou uma florzinha. | 560 |
| `enfeites/cogumelos.png` | Um grupinho de 3 cogumelos de tamanhos diferentes, com chapéu vermelho de bolinhas brancas. | 760 |
| `enfeites/banquinho.png` | Um banco de jardim pequeno, de madeira clara, visto de frente e levemente de lado. | 640 |
| `enfeites/plaquinha.png` | Uma plaquinha de madeira espetada no chão, com a **tábua lisa e vazia**. O app escreve o nome da pessoa ou do sonho em cima. Informe no relatório o retângulo da tábua em pixels. | 600 |
| `enfeites/regador.png` | Um regador de metal pintado de verde-água, apoiado no chão. | 760 |
| `enfeites/casinha-abelhas.png` | **A casinha de abelhas**: uma caixinha de madeira mel com telhadinho, em cima de um poste curto. Tem uma portinha redonda de entrada e uma plaquinha de favo de mel. Deixe a portinha visível e informe no relatório onde ela fica em pixels, porque é dali que a abelha sai. | 380 |

---

## 3. A abelha (4 quadros, igual às borboletas)

A abelha sai da casinha de vez em quando, voa até uma flor aberta, fica um
pouco "tirando o néctar" e volta para a casinha.

- **Tamanho:** 256 × 256 px, com fundo transparente.
- **Como é:** uma abelha redondinha e fofa, com listras amarelas (#f2c14e) e
  marrom-escuras, olhos grandes e asas transparentes e claras, levemente
  azuladas e brilhantes. Vista **de lado e um pouco de frente**, olhando para a
  direita, porque ela voa de um lado para o outro. O app espelha a imagem
  quando ela voa para a esquerda.
- **4 quadros das asas:**
  1. lá em cima;
  2. no meio, subindo;
  3. lá embaixo;
  4. no meio, descendo.
- **O corpo fica exatamente no mesmo lugar nos 4 quadros**, centrado em
  (128, 128). Só as asas mexem.
- **Nomes:** `extras/abelha-1.png` até `extras/abelha-4.png`.

---

## 4. Três plantas novas

Três plantas novas para colecionar no canteiro e na horta, com as mesmas 6
fases e o mesmo molde das plantas de hoje:

- tamanho 1024 × 1280;
- base do caule em (512, 920);
- só a planta, sem vaso.

Use a mesma tabela de alturas do `LEIA-ME.md`:

| Fase | Topo em y ≈ |
|---|---|
| 0 | 870 |
| 1 | 780 |
| 2 | 620 |
| 3 | 420 |
| 4 | 200 |
| 5 | 80 |

**Nomes:** `plantas/<planta>-<fase>.png`, com `rosa`, `tulipa` e `morango`.

### Rosa (`rosa`)
- **Fase 0:** a pontinha vermelho-esverdeada saindo da terra.
- **Fase 1:** um galhinho com 2 folhas serrilhadas, de verde escuro com borda
  avermelhada.
- **Fase 2:** um galho com 3 ou 4 grupos de folhas e alguns espinhos pequenos.
- **Fase 3:** uma roseira cheia, com 2 galhos.
- **Fase 4:** 2 ou 3 botões fechados, vermelhos com a ponta verde.
- **Fase 5:** 2 rosas abertas, vermelhas e cheias de pétalas, e um botão.

### Tulipa (`tulipa`)
- **Fase 0:** a ponta de um bulbo aparecendo na terra.
- **Fase 1:** 2 folhas largas e lisas, de verde-azulado, saindo juntas.
- **Fase 2:** 3 folhas compridas, em forma de lança.
- **Fase 3:** as folhas e uma haste reta no meio, sem flor.
- **Fase 4:** a haste alta com um botão fechado e alongado, rosa claro.
- **Fase 5:** a tulipa aberta, em forma de taça, rosa (#f08bb0) com a base
  mais clara. Pode ter 2 hastes, uma mais baixa.

### Morango (`morango`)
- **Fase 0:** a pontinha de um broto.
- **Fase 1:** 1 folha de 3 folíolos serrilhados.
- **Fase 2:** uma touceira baixa, com 3 ou 4 folhas de 3 folíolos.
- **Fase 3:** uma touceira cheia, mais larga do que alta.
- **Fase 4:** florzinhas brancas de miolo amarelo, e um morango verde pequeno.
- **Fase 5:** 3 ou 4 morangos vermelhos e brilhantes, com sementinhas e
  chapeuzinho verde, pendurados para fora das folhas, e uma flor branca.

**Atenção:** o morango é baixinho. Na fase 5 ele chega só até y ≈ 420, e
**tudo bem**. Ele cresce para os lados, não para cima.

---

## Entrega

```
cenario/horta.png
cenario/horta.json
cenario/fundo-horta.png
enfeites/sapinho.png, gnomo.png, cogumelos.png, banquinho.png,
         plaquinha.png, regador.png, casinha-abelhas.png
extras/abelha-1.png ... abelha-4.png
plantas/rosa-0.png ... rosa-5.png
plantas/tulipa-0.png ... tulipa-5.png
plantas/morango-0.png ... morango-5.png
```

Inclua também um relatório curto com:

- as medidas de cada imagem;
- o retângulo da tábua da plaquinha;
- a posição da portinha da casinha de abelhas;
- uma folha de contato com tudo;
- a prévia da horta.

Se não der para fazer tudo de uma vez, entregue nesta ordem: **1** (horta),
depois **4** (plantas), depois **2** e **3** (enfeites e abelha).
