import { useState, type ReactNode } from "react";
import { DreamLight, TrailDot, TrailFlag } from "../components/TrailMark";
import { Modal } from "../components/ui";

const pages: { title: string; text: string; mark: ReactNode }[] = [
  {
    title: "Seu sonho virou uma trilha",
    text: "Ela começa embaixo e sobe até o seu sonho. Corra a tela para cima para ver o que vem depois, e para baixo para ver o que você já fez.",
    mark: <DreamLight />,
  },
  {
    title: "Cada bolinha é um passo",
    text: "A que pulsa é o passo de agora. Toque nela para ver como fazer, dicas e o botão Já fiz. Pode abrir qualquer outra também: você escolhe a ordem.",
    mark: <TrailDot state="now" />,
  },
  {
    title: "Os passos formam etapas",
    text: "Cada etapa termina numa bandeira. Ali você responde se já conseguiu. Se ainda não, o app ajuda a criar novos passos.",
    mark: <TrailFlag state="now" />,
  },
  {
    title: "Mude quando quiser",
    text: "Toque no nome da etapa para ver os passos. No botão ⋯ dela, você muda, adiciona passos ou planeja sessões. Um passo que é para sempre, todo dia ou em dias da semana, vira sessão e aparece no Início. No ⋯ do alto da tela, você muda o sonho, começa outro ou pausa.",
    mark: <TrailFlag state="done" />,
  },
];

export function TrailTour({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const page = pages[index];
  const last = index === pages.length - 1;
  return (
    <Modal title="Como funciona a trilha" onClose={onClose}>
      <div className="trail-tour" aria-live="polite">
        <div className="trail-tour-mark">{page.mark}</div>
        <h3>{page.title}</h3>
        <p>{page.text}</p>
        <p className="small muted">
          {index + 1} de {pages.length}
        </p>
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          onClick={() => (last ? onClose() : setIndex(index + 1))}
        >
          {last ? "Entendi" : "Próximo"}
        </button>
        {index > 0 && (
          <button
            type="button"
            className="text-button"
            onClick={() => setIndex(index - 1)}
          >
            Voltar
          </button>
        )}
      </div>
    </Modal>
  );
}
