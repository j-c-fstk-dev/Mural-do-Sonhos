# Pedido 2: ajustes nas imagens do jardim

Este pedido continua o primeiro, que está em `LEIA-ME.md`. Valem as mesmas
regras: mesma câmera, mesma luz, mesmo estilo de massinha, PNG, sRGB e os
mesmos tamanhos. São 3 ajustes, em ordem de prioridade.

Referência do jardim atual dentro do app: `referencia/app-atual.png`.

---

## 1. Borboletas que batem as asas (4 imagens por borboleta)

Hoje o app tem uma imagem por borboleta e imita a batida de asas espremendo a
imagem na horizontal. Funciona, mas com quadros de verdade fica muito mais
bonito.

**O que fazer:** 4 quadros de cada borboleta, com as asas em ângulos
diferentes. O app passa de um quadro para o outro bem rápido (uns 12 quadros
por segundo), indo e voltando: 1 → 2 → 3 → 4 → 3 → 2 → 1. Isso faz a batida
de asas.

| Quadro | Asas                                                                    |
| ------ | ----------------------------------------------------------------------- |
| 1      | Bem abertas, planas, de frente, como a imagem de hoje.                  |
| 2      | Levantadas uns 35°.                                                     |
| 3      | Levantadas uns 65°.                                                     |
| 4      | Quase fechadas: as asas de cima quase se tocam acima do corpo, uns 85°. |

**Regras:**

- **Tamanho:** 256 × 256 px, com fundo transparente.
- **O corpo da borboleta fica parado no mesmo lugar e no mesmo tamanho nos 4
  quadros:** centro do corpo em (128, 128). Só as asas se mexem, e elas giram
  em volta do corpo. Se o corpo mexer de um quadro para o outro, a borboleta
  vai "tremer".
- Câmera de frente e levemente de cima, como hoje. A mesma em todos os quadros.
- As asas de cima e as de baixo sobem juntas.
- Quando as asas sobem, a parte de baixo delas aparece. Ela pode ser um pouco
  mais escura e com menos desenho que a parte de cima.
- Mesmas cores de hoje: lilás (#c48ad8) e laranja (#f2a65a).

**Nomes:**

```
extras/borboleta-lilas-1.png ... borboleta-lilas-4.png
extras/borboleta-laranja-1.png ... borboleta-laranja-4.png
```

**Como conferir:** abra os 4 quadros em camadas, um em cima do outro. O corpo
tem que coincidir. Se der, monte um GIF rápido (1-2-3-4-3-2-1) para ver a
batida.

Opcional: uma prévia em GIF ou MP4 de cada borboleta batendo as asas, só para
conferir. O app não usa esse arquivo.

---

## 2. Fundos mais quentes para o vaso e o canteiro (2 imagens)

Os fundos `fundo-vaso` e `fundo-canteiro` ficaram num lilás acinzentado, mais
frio e escuro que o resto do app. A planta "apaga" um pouco nesse fundo. Veja
`referencia/app-atual.png`.

**O que fazer:** refazer os dois com um céu claro e quente, como o começo de
uma manhã:

- **céu**, de cima para baixo: do pêssego bem claro (#fbe6d6) até o creme
  (#fdf4ea);
- **chão:** um gramado suave e claro, ou uma terra clara (#e9e2cf), com uma
  colina leve. Nada escuro;
- **luz:** sem sombras fortes e sem cinza. O resultado deve parecer mais claro
  que o fundo atual, nunca mais escuro.

**Regras:**

- **Tamanho:** 2560 × 1840 px, sem transparência, como antes.
- Sem sol, sem plantas e sem vaso. O app põe tudo isso por cima.
- O **fundo-canteiro** pode ter um pouco mais de chão, ou umas pedrinhas e um
  caminho bem discreto. Ele é o nível do meio, entre o vaso e o jardim.
- Não mexa no `fundo-jardim`, que ficou ótimo.

**Nomes:** os mesmos de antes, `cenario/fundo-vaso.png` e
`cenario/fundo-canteiro.png`.

---

## 3. Vaso dourado com cara de ouro (1 imagem)

O vaso dourado é o prêmio por realizar um sonho, mas hoje ele parece mostarda
fosca, quase verde-oliva.

**O que fazer:**

- um dourado quente e vivo: base em torno de #e8b93a, com reflexos claros
  (#fff1b8) e partes mais escuras âmbar (#b8821c);
- material com brilho de metal ou cerâmica esmaltada: _Metallic_ entre 0,7 e
  0,9 e _Roughness_ entre 0,2 e 0,35. Pode iluminar com um _HDRI_ suave, só
  para os reflexos;
- um reflexo vertical claro na lateral, como o risco de luz do vaso dourado
  antigo, e um brilho na borda;
- nada de verde ou oliva na cor.

**Regras:** as mesmas do primeiro pedido para vasos: 1024 × 1280, fundo
transparente, mesma câmera e mesmo enquadramento, com a terra dentro e a boca
no mesmo lugar dos outros vasos. O nome é o mesmo: `vasos/dourado.png`.

---

## Entrega

Só estes arquivos:

```
extras/borboleta-lilas-1.png ... 4.png
extras/borboleta-laranja-1.png ... 4.png
cenario/fundo-vaso.png
cenario/fundo-canteiro.png
vasos/dourado.png
```
