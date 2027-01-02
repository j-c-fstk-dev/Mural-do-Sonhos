import { Images, Plus } from "lucide-react";
import { useState } from "react";
import { Feedback, type ScreenProps } from "../components/ui";
import {
  goalsOutsideDream,
  linkedDreamPages,
  pageName,
  setBoardDream,
} from "../data/dreams";
import { newPageFormat } from "../data/muralFormat";
import { makeId } from "../data/model";
import { useAction } from "../data/useAction";

/**
 * The mural pages linked to this dream. Nothing is linked on its own: the
 * person chooses a page, or makes a new one, when they want to.
 */
export function DreamMural({
  store,
  dreamId,
}: ScreenProps & {
  dreamId: string;
}) {
  const action = useAction();
  const [choosing, setChoosing] = useState(false);
  const pages = linkedDreamPages(store.data, dreamId);
  const all = [
    { id: null as string | null, number: 1, paper: store.data.paper },
    ...store.data.pages.map((page, index) => ({
      id: page.id as string | null,
      number: index + 2,
      paper: page.paper,
    })),
  ].filter(({ paper }) => paper.dreamId !== dreamId);
  function open(pageId: string | null) {
    void action
      .run(() =>
        store.mutate((data) => {
          data.profile.active_page = pageId;
        }),
      )
      .then((ok) => {
        if (ok) location.hash = "#/mural";
      });
  }
  function link(pageId: string | null) {
    const lost = goalsOutsideDream(store.data, pageId, dreamId).length;
    if (
      lost &&
      !confirm(
        lost === 1
          ? "Um recorte desta página está ligado a uma etapa de outro sonho e vai perder essa ligação. Continuar?"
          : `${lost} recortes desta página estão ligados a etapas de outro sonho e vão perder essa ligação. Continuar?`,
      )
    )
      return;
    void action
      .run(
        () => store.mutate((data) => setBoardDream(data, pageId, dreamId)),
        "Página ligada ao sonho.",
      )
      .then((ok) => {
        if (ok) setChoosing(false);
      });
  }
  function newPage() {
    void action
      .run(() =>
        store.mutate((data) => {
          const id = makeId();
          const last = data.pages.at(-1)?.paper ?? data.paper;
          data.pages.push({
            id,
            template: "free",
            cards: [],
            free_items: [],
            paper: {
              ...last,
              title: "",
              orientation: last.orientation ?? newPageFormat(),
              columns: 2,
              dreamId,
            },
          });
          data.profile.active_page = id;
        }),
      )
      .then((ok) => {
        if (ok) location.hash = "#/mural";
      });
  }
  return (
    <div className="dream-mural">
      <Images size={17} aria-hidden="true" />
      {pages.length ? (
        <p>
          No mural:{" "}
          {pages.map((page, index) => (
            <span key={page.id ?? "first"}>
              {index > 0 && ", "}
              <button
                type="button"
                className="link-button"
                disabled={action.pending}
                onClick={() => open(page.id)}
              >
                {pageName(page.paper, page.number)}
              </button>
            </span>
          ))}
        </p>
      ) : !choosing ? (
        <p>
          <button
            type="button"
            className="link-button"
            onClick={() => setChoosing(true)}
          >
            Ligar uma página do mural a este sonho
          </button>
        </p>
      ) : (
        <div className="dream-mural-choose">
          <p>Qual página do mural é deste sonho?</p>
          <div className="inline-actions">
            {all.map((page) => (
              <button
                key={page.id ?? "first"}
                type="button"
                className="secondary"
                disabled={action.pending}
                onClick={() => link(page.id)}
              >
                {pageName(page.paper, page.number)}
              </button>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={action.pending}
              onClick={newPage}
            >
              <Plus size={16} /> Página nova
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setChoosing(false)}
            >
              Agora não
            </button>
          </div>
        </div>
      )}
      <Feedback action={action} />
    </div>
  );
}
