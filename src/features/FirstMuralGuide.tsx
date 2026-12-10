import { useEffect, useState } from "react";
import { GuideFocus } from "./GuideFocus";

const steps = [
  {
    target: "first-title",
    title: "Dê um nome à página",
    body: "Escreva em Título da página, por exemplo “Minha viagem dos sonhos”. Aí você também pode mudar a letra e a cor do título.",
    hint: "Use Salvar título ou aperte Enter.",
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
    body: "Toque numa cor, num papel pronto ou numa estampa para vestir a folha.",
    hint: "Escolha um fundo para continuar.",
  },
  {
    target: "assemble",
    title: "Monte com fotos",
    body: "Escolha uma ou mais fotos, com ou sem moldura, e toque em Montar página. Depois, toque numa foto para mudar a moldura.",
    hint: "Use Montar com fotos para continuar.",
  },
  {
    target: "stickers",
    title: "Cole uma figurinha",
    body: "Abra Figurinhas e escolha uma. Na folha, arraste para mover ou abra Tamanho e giro para ajustar.",
    hint: "Cole uma figurinha para continuar.",
  },
  {
    target: "text",
    title: "Escreva na folha",
    body: "Abra Texto e escolha um exemplo. Use o lápis na folha ou Editar texto para escrever do seu jeito. Nas ferramentas você também muda letra, tamanho, cor e fundo.",
    hint: "Coloque uma caixa de texto para continuar.",
  },
  {
    target: "finish",
    title: "A primeira página está pronta!",
    body: "Agora crie uma folha nova e experimente montar do seu jeito.",
    hint: "",
  },
] as const;

export type FirstMuralTarget = (typeof steps)[number]["target"];

export function FirstMuralGuide({
  completed,
  hidden,
  pending,
  onSkip,
  onTarget,
  onNewPage,
}: {
  completed: boolean[];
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
        <p>{step.body}</p>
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
