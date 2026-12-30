import { useEffect, useState } from "react";
import { GuideFocus } from "./GuideFocus";
import { dreamStepBody } from "../data/guideText";

type Step = {
  target: string;
  title: string;
  body: string;
  /** For the ready-made layouts, where photos stand in spaces. */
  layoutBody?: string;
};

const steps: Step[] = [
  {
    target: "layout",
    title: "Escolha o jeito da folha",
    body: "No painel Editar o mural, abra Página e toque em Trocar o modelo da página. No modelo Livre, você pode mover tudo na folha.",
  },
  {
    target: "photos",
    title: "Coloque uma foto",
    body: "Em Fotos, escolha fotos do aparelho e toque em uma para pôr na folha. Para várias fotos de uma vez, use Montar com fotos.",
    layoutBody:
      "Toque em Adicionar num espaço vazio e escolha Foto ou Frase. Ou, em Fotos, toque em uma foto e depois no espaço dela. Para várias fotos de uma vez, use Montar com fotos.",
  },
  {
    target: "text",
    title: "Escreva uma ideia",
    body: "Em Texto, escolha um exemplo. Depois, toque no texto na folha e use Editar texto, na barra que aparece ao lado dele.",
  },
  {
    target: "stickers",
    title: "Enfeite com figurinhas",
    body: "Em Texto, mais abaixo, ficam as figurinhas. Escolha uma para pôr na folha. Experimente uma estrela ao lado de um sonho.",
  },
  {
    target: "sheet",
    title: "Mova o que colocou",
    body: "Arraste para mudar de lugar. As linhas roxas ajudam a alinhar com a folha ou com outra foto. Os quadradinhos mudam o tamanho e a seta redonda gira. Ao tocar em uma foto, Recortar e Moldura aparecem ao lado dela.",
    layoutBody:
      "Toque em uma foto: na barra ao lado dela, você recorta, troca a moldura, preenche o espaço, escreve a legenda ou muda de espaço com as setas. Textos e figurinhas ficam soltos: arraste para qualquer lugar.",
  },
  {
    target: "shapes",
    title: "Desenhe com formas",
    body: "Em Formas, toque em um círculo, uma seta ou outra forma. Depois toque nela na folha para trocar a cor.",
  },
  {
    target: "format",
    title: "Mude a letra ou a cor",
    body: "Toque em um texto na folha e use Letra e cor, na barra que aparece ao lado dele. Ali você muda a letra, a cor ou o fundo do texto.",
  },
  {
    target: "layers",
    title: "Mostre o que ficou escondido",
    body: "Toque no item e use as setas da barra ao lado dele para trazer para frente ou mandar para trás. Em Ordem na folha você vê tudo o que está na página.",
    layoutBody:
      "Se um texto ou uma figurinha cobrir o outro, toque nele e use as setas da barra ao lado. Em Ordem na folha você vê todos os textos e figurinhas da página.",
  },
  {
    target: "paper",
    title: "Dê um nome e uma cor à página",
    body: "Toque no título, em cima da folha, e escreva um nome como “Viagem à praia”. Em Título e papel, você muda a letra do título, a cor e o desenho do papel ou coloca uma imagem de fundo.",
  },
  {
    target: "first-dream",
    title: "Ligue a página ao seu sonho",
    body: "",
  },
  {
    target: "first-format",
    title: "Escolha o formato da folha",
    body: "Em Formato da página, escolha Retrato para um papel de parede de celular ou Paisagem para uma folha deitada.",
  },
  {
    target: "pages",
    title: "Vire a página",
    body: "Use o botão Página, em cima da folha, para criar outra. As setas voltam ou avançam. Cada página pode ser de um sonho diferente.",
  },
  {
    target: "share",
    title: "Baixe ou compartilhe",
    body: "Embaixo da folha, a seta para baixo guarda a página como imagem, e o outro ícone compartilha. Você não precisa salvar: o aviso Mural salvo aparece a cada mudança. Se errar, use Desfazer, no alto da tela.",
  },
];

export function EditorGuide({
  free,
  hasDreams,
  onFinish,
  openMenu,
  openTools,
  compact,
  closeMenu,
  hidden,
}: {
  free: boolean;
  hasDreams: boolean;
  onFinish: () => void;
  openMenu: (target?: string) => void;
  openTools: (target?: string) => void;
  compact: boolean;
  closeMenu: () => void;
  hidden: boolean;
}) {
  const available = free
    ? steps
    : steps.filter(({ target }) => target !== "shapes");
  const [index, setIndex] = useState(0);
  const position = Math.min(index, available.length - 1);
  const step = available[position];
  const last = position === available.length - 1;
  useEffect(() => {
    if (["layout", "photos", "text", "stickers"].includes(step.target))
      openMenu(step.target);
    else if (compact) closeMenu();
    if (
      [
        "shapes",
        "layers",
        "paper",
        "format",
        "first-dream",
        "first-format",
      ].includes(step.target)
    )
      openTools(step.target);
  }, [step, openMenu, openTools, compact, closeMenu]);
  let targets = `[data-guide="${step.target}"]`;
  if (step.target === "format")
    targets = '[data-guide="format"], [data-guide="sheet"]';

  return (
    <GuideFocus targets={targets} hidden={hidden} onClose={onFinish}>
      <div aria-live="polite">
        <p className="editor-guide-count">
          Passo {position + 1} de {available.length}
        </p>
        <h2>{step.title}</h2>
        <p>
          {step.target === "first-dream"
            ? dreamStepBody(hasDreams)
            : compact && step.target === "format"
              ? "Toque em um texto e use Letra e cor, na barra que aparece ao lado dele. Tamanho e giro ficam na barra de baixo."
              : compact && step.target === "paper"
                ? "Toque no título, em cima da folha, para trocar o nome. Para mudar a cor, o desenho do papel ou pôr uma imagem, toque na folha e escolha Fundo na barra de baixo."
                : (!free && step.layoutBody) || step.body}
        </p>
      </div>
      <div className="editor-guide-actions">
        <button className="text-button" type="button" onClick={onFinish}>
          {last ? "Fechar passo a passo" : "Pular passo a passo"}
        </button>
        {position > 0 && (
          <button
            className="text-button"
            type="button"
            onClick={() => setIndex(position - 1)}
          >
            Voltar
          </button>
        )}
        <button
          type="button"
          onClick={last ? onFinish : () => setIndex(position + 1)}
        >
          {last ? "Pronto" : "Continuar"}
        </button>
      </div>
    </GuideFocus>
  );
}
