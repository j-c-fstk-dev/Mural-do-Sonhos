import { usedHeight } from "./usedHeight";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEventHandler,
  type Ref,
} from "react";
import { brandPaperUrl } from "../data/brandAssets";
import { cardLook, cardTextStyle } from "../data/cardText";
import { FILL_FOCUS_Y, isCut } from "../data/crop";
import {
  BOARD_WIDTH,
  drawShape,
  drawText,
  itemHeight,
} from "../data/freeBoard";
import { muralSlots, sortedCards } from "../data/media";
import type { Card, FreeItem, Workspace } from "../data/model";
import { boardHeight, twoColumns } from "../data/muralFormat";
import { fonts } from "../data/paper";
import type { Repository } from "../data/repository";
import { sheetWidth } from "../data/sheetWidth";
import { getSticker } from "../data/stickers";
import { useAssetImage } from "../data/useAssetImage";
import { PhotoImage } from "./PhotoImage";

/** What a card shows: the photo or the phrase, its caption and its goal. */
export function CardFace({
  card,
  goals,
  repository,
  onPhotoPointerDown,
}: {
  card: Card;
  goals: Workspace["goals"];
  repository: Repository;
  onPhotoPointerDown?: PointerEventHandler<HTMLImageElement>;
}) {
  return (
    <>
      <span className="tape" aria-hidden="true" />
      {card.asset_id ? (
        <div className="card-photo">
          <PhotoImage
            assetId={card.asset_id}
            repository={repository}
            alt={card.body}
            crop={card.crop}
            shape={card.shape}
            className={isCut(card.crop, card.shape) ? "photo-cut" : ""}
            style={
              card.fill
                ? {
                    objectPosition: `${card.focus?.x ?? 50}% ${card.focus?.y ?? FILL_FOCUS_Y}%`,
                  }
                : undefined
            }
            onPointerDown={onPhotoPointerDown}
          />
        </div>
      ) : (
        <blockquote style={cardTextStyle(card)}>{card.body}</blockquote>
      )}
      {card.caption && <p className="card-caption">{card.caption}</p>}
      {card.goal_id && (
        <a className="goal-link" href="#/plano">
          {goals.find((goal) => goal.id === card.goal_id)?.title}
        </a>
      )}
    </>
  );
}

/** A text or a shape, painted. It paints again when the letters arrive. */
export function PaintedItem({
  item,
  fontsReady,
}: {
  item: Extract<FreeItem, { kind: "text" | "shape" }>;
  fontsReady: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(2, 2);
    if (item.kind === "text") drawText(ctx, item);
    else drawShape(ctx, item);
    ctx.restore();
  }, [item, fontsReady]);
  return (
    <canvas
      ref={ref}
      width={Math.ceil(item.width * 2)}
      height={Math.ceil(itemHeight(item) * 2)}
      aria-hidden="true"
    />
  );
}

/**
 * A page made with a layout, just as in the editor: the same elements and
 * styles, only to look at.
 */
export function SheetPage({
  data,
  repository,
  style,
  ref,
}: {
  data: Workspace;
  repository: Repository;
  style?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
}) {
  const { paper, free_items } = data;
  const template = data.profile.template;
  const cards = sortedCards(data.cards);
  const pageHeight = boardHeight(paper.orientation);
  const items = free_items.filter((item) => item.kind !== "photo");
  const { url: importedUrl } = useAssetImage(paper.patternId, repository);
  const brandUrl =
    !paper.patternId && paper.brandPaper ? brandPaperUrl(paper.brandPaper) : "";
  const patternUrl = importedUrl || brandUrl;

  const [fontsReady, setFontsReady] = useState(false);
  const fontList = items
    .flatMap((item) =>
      item.kind === "text"
        ? [`${item.bold ? 700 : 400} 16px ${fonts[item.font].family}`]
        : [],
    )
    .join("|");
  useEffect(() => {
    if (!fontList) return;
    let live = true;
    void Promise.allSettled(
      fontList.split("|").map((font) => document.fonts.load(font)),
    ).then(() => {
      if (live) setFontsReady(true);
    });
    return () => {
      live = false;
    };
  }, [fontList]);

  return (
    <div
      ref={ref}
      inert
      className="mural-sheet-page template-workspace book-leaf"
      data-pattern={!!patternUrl}
      data-pattern-fit={importedUrl ? paper.patternFit : undefined}
      data-brand-paper={!!brandUrl}
      style={
        {
          ...style,
          ...(patternUrl ? { "--page-pattern": `url("${patternUrl}")` } : {}),
        } as CSSProperties
      }
    >
      <div
        className={`mural-grid template-paper ${template}`}
        data-texture={paper.texture}
        data-orientation={paper.orientation}
        data-columns={twoColumns(paper, muralSlots(cards))}
        style={{ backgroundColor: paper.background }}
      >
        {Array.from({ length: muralSlots(cards) }, (_, position) => {
          const card = cards.find((row) => row.position === position);
          return (
            <div
              key={position}
              className={`board-slot ${card ? "filled" : "vacant"}`}
            >
              {card ? (
                <article {...cardLook(card, template)}>
                  <CardFace
                    card={card}
                    goals={data.goals}
                    repository={repository}
                  />
                </article>
              ) : (
                // An empty space keeps its place, without its button.
                <div className="empty-slot-wrap">
                  <div className="empty-slot" />
                </div>
              )}
            </div>
          );
        })}
        <div className="template-overlay">
          <div className="template-elements">
            <div className="free-paper">
              {items.map((item) => (
                <div
                  className="book-element"
                  key={item.id}
                  data-item={item.id}
                  style={{
                    left: `${(item.x / BOARD_WIDTH) * 100}%`,
                    top: `${(item.y / pageHeight) * 100}%`,
                    width: `${(item.width / BOARD_WIDTH) * 100}%`,
                    height: `${(itemHeight(item) / pageHeight) * 100}%`,
                    transform: `rotate(${item.rotation}deg)`,
                  }}
                >
                  <div className={`free-item free-item-${item.kind}`}>
                    {item.kind === "text" || item.kind === "shape" ? (
                      <PaintedItem item={item} fontsReady={fontsReady} />
                    ) : item.kind === "sticker" ? (
                      <img src={getSticker(item.sticker)?.src} alt="" />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The page laid out at the editor's width, made smaller to fit here. */
export function MuralSheet({
  data,
  repository,
}: {
  data: Workspace;
  repository: Repository;
}) {
  const room = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({
    width: 0,
    height: 0,
    scale: 1,
    // The page inside the sheet: one with a format can be narrower.
    left: 0,
    page: 0,
  });
  const measure = useCallback(() => {
    const available = room.current?.clientWidth;
    if (!available || !sheet.current) return;
    const width = sheetWidth(available);
    const paper = sheet.current.querySelector<HTMLElement>(".template-paper")!;
    const height = usedHeight(paper);
    const left = paper.offsetLeft;
    const page = paper.offsetWidth;
    const tallest = paper.dataset.orientation === "portrait" ? 0.46 : 0.6;
    const scale = Math.min(
      available / (page || width),
      height ? (window.innerHeight * tallest) / height : Infinity,
    );
    setSize((old) =>
      old.width === width &&
      old.left === left &&
      old.page === page &&
      Math.abs(old.height - height) < 1 &&
      Math.abs(old.scale - scale) < 0.001
        ? old
        : { width, height, scale, left, page },
    );
  }, []);
  // Laid out at a new width, the sheet has a new height: it is measured
  // again until nothing changes.
  useEffect(measure, [measure, size]);
  useEffect(() => {
    const roomElement = room.current!;
    const sheetElement = sheet.current!;
    const observer = new ResizeObserver(measure);
    observer.observe(roomElement);
    observer.observe(sheetElement);
    // A photo or a font that arrives can change only the last row.
    for (const slot of sheetElement.querySelectorAll(".board-slot"))
      observer.observe(slot);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [data, measure]);

  return (
    <div ref={room}>
      <div
        className="mural-sheet"
        style={{
          width: size.page * size.scale || undefined,
          height: size.height * size.scale,
        }}
      >
        <SheetPage
          ref={sheet}
          data={data}
          repository={repository}
          style={{
            width: size.width || "100%",
            transform: `scale(${size.scale}) translateX(${-size.left}px)`,
          }}
        />
      </div>
    </div>
  );
}
