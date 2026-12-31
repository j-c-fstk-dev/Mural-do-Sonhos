import { useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Share2 } from "lucide-react";
import { MuralSheet } from "../components/MuralSheet";
import { Feedback, type ScreenProps } from "../components/ui";
import {
  homePageIndex,
  pagePicture,
  rememberHomePage,
  usePagePicture,
  type PreviewPage,
} from "../data/muralPreview";
import type { Repository } from "../data/repository";
import { shareImage, shareMessage } from "../data/share";
import { useAction } from "../data/useAction";

/** One page of the mural, whole and in its own shape. */
export function HomePage({
  page,
  repository,
}: {
  page: PreviewPage;
  repository: Repository;
}) {
  const free = page.data.profile.template === "free";
  const url = usePagePicture(page, repository, free);
  if (!free) return <MuralSheet data={page.data} repository={repository} />;
  return url ? (
    <div className="home-mural">
      <img src={url} alt="" draggable={false} />
    </div>
  ) : null;
}

/** How far a finger goes, in pixels, before it is a swipe and not a tap. */
const TAP = 8;
/** How far it goes to turn the page. */
const TURN = 45;

/**
 * The mural at the top of the home: the page in front, with the others
 * behind it, at its sides. A swipe or a tap brings another to the front.
 */
export function HomeMural({
  store,
  pages,
  dreamId,
}: ScreenProps & {
  pages: PreviewPage[];
  dreamId: string;
}) {
  const [front, setFront] = useState(() =>
    homePageIndex(store.data, pages, dreamId),
  );
  const [start, setStart] = useState<{ x: number; id: number } | null>(null);
  /** How far the pages were dragged; null when nobody is dragging. */
  const [drag, setDrag] = useState<number | null>(null);
  const [swiped, setSwiped] = useState(false);
  const open = useAction();
  const share = useAction();
  const count = pages.length;
  const index = Math.min(front, count - 1);
  const page = pages[index];
  // From three pages on they go around, so there is one at each side.
  const around = count > 2;

  function show(target: number) {
    const next = around
      ? (target + count) % count
      : Math.max(0, Math.min(count - 1, target));
    setFront(next);
    rememberHomePage(dreamId, pages[next].id);
  }

  function place(position: number) {
    // Half of the stage's width brings the next page to the front.
    const away = position - index + (drag ?? 0) / 220;
    return around
      ? ((((away + count / 2) % count) + count) % count) - count / 2
      : away;
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!start || start.id !== event.pointerId) return;
    const distance = event.clientX - start.x;
    if (drag === null) {
      if (Math.abs(distance) < TAP) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setSwiped(true);
    }
    setDrag(Math.max(-220, Math.min(220, distance)));
  }

  function release(turn: boolean) {
    if (turn && drag !== null && Math.abs(drag) > TURN)
      show(index + (drag < 0 ? 1 : -1));
    setStart(null);
    setDrag(null);
  }

  /** The editor opens on the page that is in front here. */
  function edit() {
    const go = () => {
      location.hash = "/mural";
    };
    if (store.data.profile.active_page === page.id) return go();
    void open
      .run(() =>
        store.mutate((data) => {
          data.profile.active_page = page.id;
        }),
      )
      .then((ok) => {
        if (ok) go();
      });
  }

  return (
    <section
      className="home-mural-card"
      aria-label="Meu mural"
      aria-roledescription={count > 1 ? "carrossel" : undefined}
    >
      <div
        className="mural-stage"
        data-alone={count === 1}
        data-dragging={drag !== null}
        onPointerDown={(event) => {
          setSwiped(false);
          if (count > 1 && event.isPrimary && event.button === 0)
            setStart({ x: event.clientX, id: event.pointerId });
        }}
        onPointerMove={move}
        onPointerUp={() => release(true)}
        onPointerCancel={() => release(false)}
        onClickCapture={(event) => {
          // The end of a swipe is not a tap on the page.
          if (!swiped || event.detail === 0) return;
          event.preventDefault();
          event.stopPropagation();
          setSwiped(false);
        }}
      >
        {pages.map((item, position) => {
          const away = place(position);
          const distance = Math.abs(away);
          const edge = around ? Math.min(count / 2, 2.5) : 2.5;
          if (distance > 2.5) return null;
          const inFront = position === index;
          return (
            <div
              key={item.id ?? "first"}
              className="mural-stage-page home-sheet"
              data-front={inFront}
              style={{
                transform: `translateX(${away * (distance > 1 ? 34 + 18 / distance : 52)}%) scale(${1 - Math.min(distance, 2.5) * 0.2})`,
                zIndex: 10 - Math.round(distance * 2),
                opacity: Math.max(0, Math.min(1, (edge - distance) / 0.5)),
              }}
            >
              <HomePage page={item} repository={store.repository} />
              {inFront ? (
                <a
                  href="#/mural"
                  draggable={false}
                  aria-label="Abrir meu mural"
                  onClick={(event) => {
                    event.preventDefault();
                    edit();
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="mural-stage-pick"
                  aria-label={`Ver ${item.name}`}
                  tabIndex={-1}
                  onClick={() => show(position)}
                />
              )}
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div className="mural-stage-name">
          <button
            type="button"
            className="icon-button"
            aria-label="Página anterior do mural"
            disabled={!around && index === 0}
            onClick={() => show(index - 1)}
          >
            <ChevronLeft size={22} />
          </button>
          <p aria-live="polite">
            <strong>{page.name}</strong>
            <span>
              {index + 1} de {count}
            </span>
          </p>
          <button
            type="button"
            className="icon-button"
            aria-label="Próxima página do mural"
            disabled={!around && index === count - 1}
            onClick={() => show(index + 1)}
          >
            <ChevronRight size={22} />
          </button>
        </div>
      )}
      <div className="home-mural-links">
        <button
          type="button"
          className="text-button"
          disabled={share.pending}
          onClick={() =>
            void share.run(
              async () =>
                shareImage(
                  await pagePicture(page.data, store.repository),
                  "meu-mural-dos-sonhos.png",
                  "Esse é o meu mural dos sonhos ✨",
                ),
              shareMessage,
            )
          }
        >
          <Share2 size={16} /> Compartilhar
        </button>
        <button type="button" className="text-button" onClick={edit}>
          Abrir meu mural →
        </button>
      </div>
      <Feedback action={share} />
      <Feedback action={open} />
    </section>
  );
}
