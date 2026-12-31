import { ArrowRight, Check, Compass, Plus } from "lucide-react";
import { useState } from "react";
import { Celebrate } from "../components/Celebrate";
import { Feedback, Modal } from "../components/ui";
import type { allDreams } from "../data/dreams";
import type { useAction } from "../data/useAction";

type Dream = ReturnType<typeof allDreams>[number];

/**
 * The page of the mural is ready: it goes with a dream the person already
 * has, or it starts a new one.
 */
export function MuralReady({
  dreams,
  linked,
  newDreamHref,
  action,
  onLink,
  onClose,
}: {
  dreams: Dream[];
  linked: Dream | null;
  newDreamHref: string;
  action: ReturnType<typeof useAction>;
  /** Links the page; false when the person gave up or it could not be saved. */
  onLink: (dreamId: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [changing, setChanging] = useState(false);
  const newDream = (
    <a
      href={newDreamHref}
      className={dreams.length ? "button secondary" : "button"}
    >
      <Plus size={18} aria-hidden="true" /> Criar um sonho novo
    </a>
  );

  if (linked && !changing)
    return (
      <Modal
        title="Seu mural está pronto!"
        className="mural-ready"
        onClose={onClose}
      >
        <Celebrate sound="step" pieces={14} />
        <p>Esta página é do sonho:</p>
        <p className="mural-ready-dream">
          <Check size={20} aria-hidden="true" /> {linked.description}
        </p>
        <div className="mural-ready-actions">
          <a href={`#/plano/sonho/${linked.id}`} className="button">
            Ver o meu sonho <ArrowRight size={18} aria-hidden="true" />
          </a>
          <button type="button" className="secondary" onClick={onClose}>
            Continuar no mural
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => setChanging(true)}
          >
            Trocar o sonho desta página
          </button>
        </div>
        <Feedback action={action} />
      </Modal>
    );

  return (
    <Modal
      title={changing ? "Trocar o sonho" : "Seu mural está pronto!"}
      className="mural-ready"
      onClose={onClose}
    >
      <p>
        {dreams.length
          ? "De qual sonho é esta página?"
          : "Agora conte qual é esse sonho e receba o caminho até ele, em passos pequenos."}
      </p>
      <div className="mural-ready-actions">
        {dreams.map((dream) => (
          <button
            key={dream.id}
            type="button"
            className="mural-ready-choice"
            disabled={action.pending}
            onClick={() =>
              void onLink(dream.id).then((ok) => {
                if (ok) setChanging(false);
              })
            }
          >
            <Compass size={18} aria-hidden="true" />
            <span>{dream.description}</span>
          </button>
        ))}
        {newDream}
        <button type="button" className="text-button" onClick={onClose}>
          Agora não
        </button>
      </div>
      <Feedback action={action} />
    </Modal>
  );
}
