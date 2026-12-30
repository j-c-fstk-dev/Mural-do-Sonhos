import { Check, Sprout, Star } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Modal } from "../components/ui";

const pages: { title: string; text: string; mark: ReactNode }[] = [
  {
    title: "Seu sonho virou uma trilha",
    text: "Ela começa embaixo e sobe até o seu sonho. Corra a tela para cima para ver o que vem depois, e para baixo para ver o que você já fez.",
    mark: <Sprout size={34} />,
  },
  {
    title: "Cada círculo é um passo",
    text: "O amarelo é o passo de agora. Toque nele para ver como fazer, dicas e o botão Já fiz. Pode abrir qualquer outro também: você escolhe a ordem.",
    mark: <Star size={34} />,
  },
  {
    title: "Os passos formam etapas",
    text: "Cada etapa termina numa planta, que cresce com os seus passos. No fim dela, você responde se já conseguiu. Se ainda não, o app ajuda a criar novos passos.",
    mark: <Check size={34} />,
  },
  {
    title: "Mude quando quiser",
    text: "Toque no nome da etapa para adicionar passos, mudar ou planejar sessões. No botão ⋯ do alto, você muda o sonho, começa outro ou pausa.",
    mark: <span aria-hidden="true">⋯</span>,
  },
];

export function TrailTour({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const page = pages[index];
  const last = index === pages.length - 1;
  return (
    <Modal title="Como funciona a trilha" onClose={onClose}>
      <div className="trail-tour" aria-live="polite">
        <span className="trail-tour-mark" aria-hidden="true">
          {page.mark}
        </span>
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
