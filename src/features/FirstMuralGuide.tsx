import { useEffect, useState } from "react";
import { GuideFocus } from "./GuideFocus";
import { dreamStepBody } from "../data/guideText";

const steps = [
  {
    target: "first-title",
    title: "Dê um nome à página",
    body: "Escreva em Título da página, por exemplo “Minha viagem dos sonhos”. Aí você também muda a letra e a cor. Depois, é só tocar no título, em cima da folha, para trocar o nome.",
    hint: "Use Salvar título ou aperte Enter.",
  },
  {
    target: "first-dream",
    title: "Ligue a página ao seu sonho",
    body: "",
    hint: "",
  },
  {
    target: "first-format",
    title: "Escolha o formato da folha",
    body: "Quer usar o mural como papel de parede do celular? Escolha Retrato. Para uma folha deitada, escolha Paisagem. Você pode manter o formato atual e tocar em Continuar.",
    hint: "",
  },
  {
    target: "first-paper",
    title: "Escolha o fundo",
    body: "Escolha uma cor, um desenho de papel ou um dos Fundos da marca. Também dá para colocar uma imagem sua no fundo.",
    hint: "Escolha um fundo para continuar.",
  },
  {
    target: "assemble",
    title: "Monte com fotos",
    body: "Escolha uma ou mais fotos, com ou sem moldura, e toque em Montar página. Depois, toque numa foto da folha: Recortar, Moldura e Preencher aparecem ao lado dela.",
    hint: "Use Montar com fotos para continuar.",
  },
  {
    target: "stickers",
    title: "Cole uma figurinha",
    body: "Escolha uma figurinha no painel. Na folha, arraste para mover, puxe os quadradinhos para mudar o tamanho e use a seta redonda para girar.",
    hint: "Cole uma figurinha para continuar.",
  },
  {
    target: "text",
    title: "Escreva na folha",
    body: "Escolha um exemplo no painel. Depois, toque no texto na folha: na barra ao lado dele, use Editar texto para escrever do seu jeito e Letra e cor para mudar o visual.",
    hint: "Coloque uma caixa de texto para continuar.",
  },
  {
    target: "finish",
    title: "A primeira página está pronta!",
    body: "O mural salva sozinho a cada mudança e aparece no Início. Agora crie uma folha nova e experimente montar do seu jeito.",
    hint: "",
  },
] as const;

export type FirstMuralTarget = (typeof steps)[number]["target"];

export function FirstMuralGuide({
  completed,
  hasDreams,
  hidden,
  pending,
  onSkip,
  onTarget,
  onNewPage,
}: {
  completed: boolean[];
  hasDreams: boolean;
  hidden: boolean;
  pending: boolean;
  onSkip: () => void;
  onTarget: (target: FirstMuralTarget) => void;
  onNewPage: () => void;
}) {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;
  useEffect(() => onTarget(step.target), [step, onTarget]);
  let targets: string | null = `[data-guide="${step.target}"]`;
  if (step.target === "text" || step.target === "stickers") {
    const picker =
      step.target === "text" ? ".book-text-insert" : ".book-sticker-options";
    targets = completed[index]
      ? null
      : `${picker}, ${targets}[aria-expanded="false"]`;
  }
  if (last || (step.target === "assemble" && completed[index])) targets = null;

  return (
    <GuideFocus targets={targets} hidden={hidden} onClose={onSkip}>
      <div aria-live="polite">
        <p className="editor-guide-count">
          Passo {index + 1} de {steps.length}
        </p>
        <h2>{step.title}</h2>
        <p>
          {step.target === "first-dream" ? dreamStepBody(hasDreams) : step.body}
        </p>
      </div>
      <div className="editor-guide-actions">
        <button type="button" className="text-button" onClick={onSkip}>
          Pular passo a passo
        </button>
        {(step.target !== "assemble" || completed[index]) && (
          <button
            type="button"
            disabled={pending || (!last && !completed[index])}
            onClick={last ? onNewPage : () => setIndex(index + 1)}
          >
            {last ? "Criar página 2" : "Continuar"}
          </button>
        )}
      </div>
      {!last && !completed[index] && <p className="small muted">{step.hint}</p>}
    </GuideFocus>
  );
}
