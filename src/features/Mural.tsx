import type { EditContext, EditTool } from "./EditorDock";
import { createPortal } from "react-dom";
import { useAction } from "../data/useAction";
import { useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Crop as CropIcon,
  Download,
  Expand,
  Grip,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  Quote,
  Shrink,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { shareImage, shareMessage } from "../data/share";
import {
  exportMural,
  renderMural,
  importGalleryPhotos,
  removeGalleryPhoto,
  sortedCards,
} from "../data/media";
import { now, rowBase, type Card, type PhotoFrame } from "../data/model";
import { photoCard } from "../data/autoMural";
import { boardDreamId, cardDreamId } from "../data/dreams";
import { PhotoFrameField } from "../components/PhotoFrameField";
import { LocalImage } from "../components/LocalImage";
import { PhotoImage } from "../components/PhotoImage";
import { FILL_FOCUS_Y, isCut, type Crop, type CropShape } from "../data/crop";
import { CropEditor } from "./CropEditor";
import {
  FrameMenu,
  ItemToolbar,
  TextStyleMenu,
  type LibrarySlots,
} from "./ItemToolbar";
import { cardTextStyle } from "../data/cardText";
import { FreeMural } from "./FreeMural";
import { Feedback, Modal, Submit, type ScreenProps } from "../components/ui";
type Placement = { kind: "photo" | "card"; id: string };
/** Cards in the first row get their options below, inside the sheet. */
function columnsOf(template: string) {
  return template === "mosaic" ? 4 : 3;
}
function CardEditor({
  store,
  card,
  position: wanted,
  onClose,
}: ScreenProps & {
  card: Card | null;
  /** The space a new phrase goes to; the first free one when not given. */
  position?: number;
  onClose: () => void;
}) {
  const [body, setBody] = useState(card?.body || "");
  const [caption, setCaption] = useState(card?.caption || "");
  const [color, setColor] = useState<Card["color"]>(card?.color || "lavender");
  const [frame, setFrame] = useState(card?.frame);
  const [goalId, setGoalId] = useState(card?.goal_id || "");
  const action = useAction();
  // Only the goals of this page's dream, and the one already linked.
  const pageDream = boardDreamId(store.data, store.data.paper);
  const goalChoices = store.data.goals.filter(
    (goal) =>
      (pageDream && goal.dream_id === pageDream) || goal.id === card?.goal_id,
  );
  return (
    <Modal
      title={card ? "Editar cartão" : "Uma frase para o mural"}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run(() =>
              store.mutate((data) => {
                if (card)
                  Object.assign(
                    data.cards.find((row) => row.id === card.id)!,
                    {
                      body: body.trim(),
                      caption: caption.trim(),
                      color,
                      frame,
                      goal_id: goalId || null,
                      updated_at: now(),
                    },
                  );
                else {
                  if (data.cards.length >= 40)
                    throw new Error(
                      "Esta folha já tem 40 cartões. Abra outra ou tire um cartão.",
                    );
                  const free = (index: number) =>
                    !data.cards.some((row) => row.position === index);
                  const position =
                    wanted !== undefined && free(wanted)
                      ? wanted
                      : Array.from({ length: 40 }, (_, index) => index).find(
                          free,
                        )!;
                  data.cards.push({
                    ...rowBase(),
                    dream_id: cardDreamId(data),
                    kind: "quote",
                    asset_id: null,
                    body: body.trim(),
                    caption: caption.trim(),
                    color,
                    goal_id: goalId || null,
                    position,
                  });
                }
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          {card?.kind === "image" ? "O que aparece na foto?" : "Sua frase"}
          <textarea
            autoFocus
            required
            maxLength={1000}
            rows={3}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </label>
        <label>
          Legenda <span className="muted">(opcional)</span>
          <input
            maxLength={250}
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
          />
        </label>
        {card?.kind === "image" && (
          <PhotoFrameField value={frame} onChange={setFrame} fromLayout />
        )}
        <label>
          Cor do cartão
          <select
            value={color}
            onChange={(event) => setColor(event.target.value as Card["color"])}
          >
            <option value="lavender">Lavanda</option>
            <option value="peach">Pêssego</option>
            <option value="sage">Sálvia</option>
            <option value="butter">Amarelo suave</option>
          </select>
        </label>
        {goalChoices.length > 0 && (
          <label>
            Ligar a uma meta
            <select
              value={goalId}
              onChange={(event) => setGoalId(event.target.value)}
            >
              <option value="">Nenhuma meta</option>
              {goalChoices.map((goal) => (
                <option key={goal.id} value={goal.id}>
                  {goal.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <Feedback action={action} />
        <Submit pending={action.pending}>Salvar cartão</Submit>
      </form>
    </Modal>
  );
}
export function Mural({
  store,
  library,
  inspector,
  closeMobileSidebar,
  showInspector,
  onContext,
  openTool,
  dismiss = 0,
}: ScreenProps & {
  openTool?: (context: EditContext, tool: EditTool) => void;
  /** Goes up when the person taps outside the sheet: nothing stays selected. */
  dismiss?: number;
  library: LibrarySlots;
  inspector: HTMLElement | null;
  closeMobileSidebar: () => void;
  showInspector: () => void;
  onContext?: (context: EditContext) => void;
}) {
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [deselection, setDeselection] = useState(0);
  const [activeCardState, setActiveCardState] = useState<{
    id: string;
    dismiss: number;
  } | null>(null);
  const activeCardId =
    activeCardState?.dismiss === dismiss ? activeCardState.id : null;
  const setActiveCard = (id: string | null) =>
    setActiveCardState(id ? { id, dismiss } : null);
  const [editor, setEditor] = useState<Card | "quote" | null>(null);
  const [quoteSlot, setQuoteSlot] = useState<number>();
  /** An empty space asks what goes in it: a photo or a phrase. */
  const [choiceSlot, setChoiceSlot] = useState<number | null>(null);
  const [newFrame, setNewFrame] = useState<PhotoFrame>();
  const [selection, setSelection] = useState<Placement | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [pointerDrag, setPointerDrag] = useState(false);
  const [extraSlots, setExtraSlots] = useState(0);
  const [pickSlot, setPickSlot] = useState<number | null>(null);
  const uploadSlot = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dragged = useRef<Placement | null>(null);
  const action = useAction();
  const cards = sortedCards(store.data.cards);
  const activeCard = cards.find((card) => card.id === activeCardId);
  const [cropId, setCropId] = useState<string | null>(null);
  const cropping = cards.find((card) => card.id === cropId && card.asset_id);
  function applyCut(card: Card, cut: { crop?: Crop; shape?: CropShape }) {
    void action
      .run(
        () =>
          store.mutate((data) => {
            const row = data.cards.find((entry) => entry.id === card.id);
            if (!row) return;
            row.crop = cut.crop;
            row.shape = cut.shape;
            if (!cut.crop) delete row.crop;
            if (!cut.shape) delete row.shape;
            row.updated_at = now();
          }),
        cut.crop || cut.shape ? "Recorte aplicado." : "Recorte retirado.",
      )
      .then((ok) => {
        if (ok) setCropId(null);
      });
  }
  function updateCard(card: Card, patch: Partial<Card>, done?: string) {
    return action.run(
      () =>
        store.mutate((data) => {
          const row = data.cards.find((entry) => entry.id === card.id);
          if (!row) return;
          Object.assign(row, patch, { updated_at: now() });
          for (const key of Object.keys(patch) as (keyof Card)[])
            if (patch[key] === undefined) delete row[key];
        }),
      done,
    );
  }
  /** Dragging a photo that fills its space picks the part that shows. */
  function startReframe(event: PointerEvent<HTMLImageElement>, card: Card) {
    if (!card.fill || activeCardId !== card.id || event.button !== 0) return;
    const image = event.currentTarget;
    const rect = image.getBoundingClientRect();
    if (!image.naturalWidth || !rect.width) return;
    event.preventDefault();
    event.stopPropagation();
    const scale = Math.max(
      rect.width / image.naturalWidth,
      rect.height / image.naturalHeight,
    );
    const overflowX = image.naturalWidth * scale - rect.width;
    const overflowY = image.naturalHeight * scale - rect.height;
    const start = {
      x: event.clientX,
      y: event.clientY,
      focusX: card.focus?.x ?? 50,
      focusY: card.focus?.y ?? FILL_FOCUS_Y,
    };
    let focus = { x: start.focusX, y: start.focusY };
    const clamp = (value: number) =>
      Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
    function move(moveEvent: globalThis.PointerEvent) {
      focus = {
        x:
          overflowX > 1
            ? clamp(
                start.focusX -
                  ((moveEvent.clientX - start.x) / overflowX) * 100,
              )
            : start.focusX,
        y:
          overflowY > 1
            ? clamp(
                start.focusY -
                  ((moveEvent.clientY - start.y) / overflowY) * 100,
              )
            : start.focusY,
      };
      image.style.objectPosition = `${focus.x}% ${focus.y}%`;
    }
    function end() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (focus.x !== start.focusX || focus.y !== start.focusY)
        void updateCard(card, { focus });
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  function deactivate() {
    setActiveCard(null);
    setDeselection((value) => value + 1);
    onContext?.("paper");
  }
  function activateCard(card: Card) {
    setActiveCard(card.id);
    setDeselection((value) => value + 1);
    onContext?.(card.kind === "image" ? "card-photo" : "card-text");
  }
  function removeCard(card: Card) {
    if (!confirm("Tirar este cartão da folha? A foto fica na galeria.")) return;
    void action
      .run(() =>
        store.mutate((data) => {
          data.cards = data.cards.filter((row) => row.id !== card.id);
        }),
      )
      .then((ok) => {
        if (ok && activeCardId === card.id) {
          setActiveCard(null);
          onContext?.("paper");
        }
      });
  }
  const slotCount = Math.min(
    40,
    Math.max(6, Math.ceil(((cards.at(-1)?.position ?? -1) + 1) / 6) * 6) +
      extraSlots,
  );
  function place(item: Placement, position: number) {
    void action
      .run(
        () =>
          store.mutate((data) => {
            const target = data.cards.find(
              (card) => card.position === position,
            );
            if (item.kind === "card") {
              const source = data.cards.find((card) => card.id === item.id);
              if (!source || source.position === position) return;
              if (target) {
                target.position = source.position;
                target.updated_at = now();
              }
              source.position = position;
              source.updated_at = now();
            } else {
              const photo = data.gallery.find((photo) => photo.id === item.id);
              if (!photo) throw new Error("Foto não encontrada na galeria.");
              const existing = data.cards.find(
                (card) => card.asset_id === item.id,
              );
              if (existing) {
                if (target && target.id !== existing.id) {
                  target.position = existing.position;
                  target.updated_at = now();
                }
                existing.position = position;
                existing.updated_at = now();
              } else if (target)
                Object.assign(target, {
                  kind: "image",
                  asset_id: photo.id,
                  body: photo.label,
                  frame: newFrame,
                  caption: "",
                  updated_at: now(),
                });
              else data.cards.push(photoCard(data, photo, position, newFrame));
            }
          }),
        "Cartão na folha.",
      )
      .then((ok) => {
        if (ok) setSelection(null);
      });
    setHover(null);
  }
  async function upload(files: File[], position: number | null) {
    await action.run(
      async () => {
        const photos = await importGalleryPhotos(
          files,
          store.mutate,
          (data, photo) => {
            if (position === null) return;
            if (data.cards.some((card) => card.position === position))
              throw new Error("O espaço já tem uma foto. Escolha outro.");
            data.cards.push(photoCard(data, photo, position, newFrame));
          },
        );
        if (position !== null) setPickSlot(null);
        else if (photos[0]) setSelection({ kind: "photo", id: photos[0].id });
      },
      position === null
        ? "Foto selecionada. Toque onde ela deve ficar."
        : files.length === 1
          ? "Foto colocada na folha."
          : "Primeira foto na folha. As demais estão na galeria.",
    );
  }
  function removePhoto(id: string) {
    if (!confirm("Apagar esta foto de todas as páginas e da galeria?")) return;
    void action
      .run(() => removeGalleryPhoto(id, store.mutate))
      .then((ok) => {
        if (ok) setSelection(null);
      });
  }
  function pointerDown(
    event: PointerEvent<HTMLButtonElement>,
    item: Placement,
  ) {
    if (event.button !== 0) return;
    dragged.current = item;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPointerDrag(true);
    setSelection(item);
  }
  function slotAt(event: PointerEvent<HTMLButtonElement>) {
    // Pointer capture keeps events on the handle. Match client coordinates to
    // DOM rectangles, including when the mobile visual viewport is offset.
    return [...document.querySelectorAll<HTMLElement>("[data-slot]")].find(
      (slot) => {
        const rect = slot.getBoundingClientRect();
        return (
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
        );
      },
    );
  }
  function pointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!dragged.current) return;
    const slot = slotAt(event);
    setHover(slot ? Number(slot.dataset.slot) : null);
  }
  function pointerUp(event: PointerEvent<HTMLButtonElement>) {
    if (!dragged.current) return;
    const slot = slotAt(event);
    if (slot) place(dragged.current, Number(slot.dataset.slot));
    dragged.current = null;
    setPointerDrag(false);
    setHover(null);
  }
  if (store.data.profile.template === "free")
    return (
      <FreeMural
        store={store}
        library={library}
        inspector={inspector}
        closeMobileSidebar={closeMobileSidebar}
        showInspector={showInspector}
        onContext={onContext}
        openTool={openTool}
        deselection={dismiss}
      />
    );

  return (
    <div className="template-workspace">
      {inspector &&
        activeCard &&
        createPortal(
          <div className="book-tool card-panel" data-dock-group="card">
            <p className="card-panel-title">
              {activeCard.kind === "image"
                ? `Foto do espaço ${activeCard.position + 1}`
                : `Frase do espaço ${activeCard.position + 1}`}
            </p>
            {activeCard.kind === "image" && activeCard.asset_id && (
              <div data-dock-field="cut" className="book-cut-field">
                <button
                  type="button"
                  className="secondary"
                  disabled={action.pending}
                  onClick={() => setCropId(activeCard.id)}
                >
                  {isCut(activeCard.crop, activeCard.shape)
                    ? "Mudar o recorte"
                    : "Recortar e enquadrar"}
                </button>
              </div>
            )}
            {activeCard.kind === "image" && (
              <div data-dock-field="frame">
                <PhotoFrameField
                  fromLayout
                  value={activeCard.frame}
                  onChange={(frame) =>
                    void action.run(() =>
                      store.mutate((data) => {
                        const card = data.cards.find(
                          (row) => row.id === activeCard.id,
                        );
                        if (card)
                          Object.assign(card, { frame, updated_at: now() });
                      }),
                    )
                  }
                />
              </div>
            )}
            <button
              type="button"
              className="card-panel-button"
              data-dock-field="card"
              onClick={() => setEditor(activeCard)}
            >
              <Pencil size={16} aria-hidden="true" />
              {activeCard.kind === "image"
                ? "Editar a legenda"
                : "Editar o texto da frase"}
            </button>
            <p className="card-panel-label">Posição na folha</p>
            <div data-dock-field="layers" className="card-panel-row">
              <button
                type="button"
                className="card-panel-button"
                disabled={activeCard.position === 0 || action.pending}
                onClick={() =>
                  place(
                    { kind: "card", id: activeCard.id },
                    activeCard.position - 1,
                  )
                }
              >
                <ArrowLeft size={16} aria-hidden="true" /> Espaço anterior
              </button>
              <button
                type="button"
                className="card-panel-button"
                disabled={activeCard.position >= 39 || action.pending}
                onClick={() =>
                  place(
                    { kind: "card", id: activeCard.id },
                    activeCard.position + 1,
                  )
                }
              >
                Próximo espaço <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className="card-panel-button card-panel-remove"
              data-dock-field="remove"
              onClick={() => removeCard(activeCard)}
            >
              <Trash2 size={16} aria-hidden="true" /> Tirar da folha
            </button>
          </div>,
          inspector,
        )}
      {pickSlot !== null && (
        <Modal
          title={`Foto para o espaço ${pickSlot + 1}`}
          onClose={() => setPickSlot(null)}
        >
          <button
            disabled={action.pending || store.data.gallery.length >= 40}
            onClick={() => {
              uploadSlot.current = pickSlot;
              fileInput.current?.click();
            }}
          >
            Escolher do aparelho
          </button>
          <div className="gallery-grid">
            {store.data.gallery.map((photo) => (
              <button
                key={photo.id}
                className="photo-select"
                aria-label={`Usar foto: ${photo.label}`}
                onClick={() => {
                  place({ kind: "photo", id: photo.id }, pickSlot);
                  setPickSlot(null);
                }}
              >
                <LocalImage
                  assetId={photo.id}
                  repository={store.repository}
                  alt={photo.label}
                />
              </button>
            ))}
          </div>
          <Feedback action={action} />
        </Modal>
      )}
      {library.photos &&
        createPortal(
          <div
            className="book-gallery"
            data-guide="photos"
            data-library="photos"
          >
            <h2>
              <Images size={20} /> Suas fotos
            </h2>
            <p className="small muted">
              Toque em uma foto e depois em um espaço da folha. Você também pode
              arrastar.
            </p>
            <button
              className="upload-button"
              data-library-focus
              onClick={() => {
                uploadSlot.current = null;
                fileInput.current?.click();
              }}
              disabled={action.pending || store.data.gallery.length >= 40}
            >
              <ImagePlus size={20} /> Escolher fotos
            </button>
            <input
              className="sr-only"
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              aria-label="Selecionar fotos da galeria"
              onChange={(event) => {
                const files = Array.from(event.target.files || []);
                event.target.value = "";
                const position = uploadSlot.current;
                uploadSlot.current = null;
                if (files.length) void upload(files, position);
              }}
            />
            <p className="small muted">
              JPG, PNG ou WebP · até 10 MB por foto
              <br />
              {store.data.gallery.length}/40 fotos · salvas neste aparelho
            </p>
            {!!store.data.gallery.length && (
              <PhotoFrameField
                value={newFrame}
                onChange={setNewFrame}
                fromLayout
              />
            )}
            <div className="gallery-grid">
              {store.data.gallery.map((photo) => (
                <div
                  className={`gallery-photo ${selection?.id === photo.id ? "selected" : ""}`}
                  key={photo.id}
                >
                  <button
                    className="photo-select"
                    aria-label={`Selecionar foto: ${photo.label}`}
                    aria-pressed={selection?.id === photo.id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(
                        "application/x-mural",
                        JSON.stringify({ kind: "photo", id: photo.id }),
                      );
                      event.dataTransfer.effectAllowed = "move";
                      setSelection({ kind: "photo", id: photo.id });
                    }}
                    onClick={() => {
                      setSelection({ kind: "photo", id: photo.id });
                      closeMobileSidebar();
                    }}
                  >
                    <LocalImage
                      assetId={photo.id}
                      repository={store.repository}
                      alt={photo.label}
                    />
                  </button>
                  <div className="gallery-photo-tools">
                    <button
                      className="drag-handle icon-button"
                      aria-label={`Arrastar foto: ${photo.label}`}
                      onPointerDown={(event) =>
                        pointerDown(event, { kind: "photo", id: photo.id })
                      }
                      onPointerMove={pointerMove}
                      onPointerUp={pointerUp}
                      onPointerCancel={() => {
                        dragged.current = null;
                        setPointerDrag(false);
                        setHover(null);
                      }}
                    >
                      <Grip size={15} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Excluir foto: ${photo.label}`}
                      disabled={action.pending}
                      onClick={() => removePhoto(photo.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {!store.data.gallery.length && (
              <div className="gallery-empty">
                <Images size={28} />
                <p>Exemplo: uma foto do lugar que você quer visitar.</p>
              </div>
            )}
            <p className="small muted book-prompts-hint">
              Não tem a foto que imagina?{" "}
              <a href="#/prompts">Crie uma imagem com IA</a>
            </p>
          </div>,
          library.photos,
        )}
      <section className="board-area">
        {selection && (
          <div className="selection-note" role="status">
            <span>
              {pointerDrag
                ? "Solte no espaço escolhido."
                : "Toque onde a foto deve ficar. Se já tiver outra, ela será trocada."}
            </span>
            <button
              className="icon-button"
              aria-label="Cancelar seleção"
              onClick={() => setSelection(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <Feedback action={action} />
        <div
          data-guide="sheet"
          onClick={(event) => {
            if (event.target === event.currentTarget) deactivate();
          }}
          className={`mural-grid template-paper ${store.data.profile.template} ${selection ? "placing" : ""}`}
          data-texture={store.data.paper.texture}
          data-orientation={store.data.paper.orientation}
          style={{ backgroundColor: store.data.paper.background }}
        >
          {Array.from({ length: slotCount }, (_, position) => {
            const card = cards.find((row) => row.position === position);
            return (
              <div
                key={position}
                className={`board-slot ${hover === position ? "drop-hover" : ""} ${card ? "filled" : "vacant"}`}
                data-slot={position}
                onDragOver={(event) => {
                  if (
                    event.dataTransfer.types.includes("application/x-mural")
                  ) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setHover(position);
                  }
                }}
                onDragLeave={() => setHover(null)}
                onDrop={(event) => {
                  event.preventDefault();
                  try {
                    const item = JSON.parse(
                      event.dataTransfer.getData("application/x-mural"),
                    ) as Placement;
                    if (
                      (item.kind === "card" || item.kind === "photo") &&
                      typeof item.id === "string"
                    )
                      place(item, position);
                  } catch {
                    setHover(null);
                  }
                }}
              >
                {card ? (
                  <article
                    className={`mural-card ${card.color}`}
                    data-kind={card.kind}
                    data-frame={
                      card.kind === "image"
                        ? (card.frame ??
                          (store.data.profile.template === "polaroid"
                            ? "polaroid"
                            : "model"))
                        : undefined
                    }
                    data-fill={
                      (card.kind === "image" && card.fill) || undefined
                    }
                    data-length={
                      card.kind === "quote"
                        ? card.body.length <= 40
                          ? "short"
                          : card.body.length <= 120
                            ? "medium"
                            : "long"
                        : undefined
                    }
                    data-active-card={activeCardId === card.id}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        activateCard(card);
                      }
                      if (event.key === "Escape" && activeCardId === card.id) {
                        event.stopPropagation();
                        deactivate();
                      }
                    }}
                    onClick={(event) => {
                      if (
                        !(event.target as HTMLElement).closest(
                          "button, a, .item-toolbar",
                        )
                      )
                        activateCard(card);
                    }}
                    draggable={!(card.fill && activeCardId === card.id)}
                    onDragStart={(event) => {
                      event.dataTransfer.setData(
                        "application/x-mural",
                        JSON.stringify({ kind: "card", id: card.id }),
                      );
                      event.dataTransfer.effectAllowed = "move";
                    }}
                  >
                    <span className="tape" aria-hidden="true" />
                    {card.asset_id ? (
                      <div className="card-photo">
                        <PhotoImage
                          assetId={card.asset_id}
                          repository={store.repository}
                          alt={card.body}
                          crop={card.crop}
                          shape={card.shape}
                          className={
                            isCut(card.crop, card.shape) ? "photo-cut" : ""
                          }
                          style={
                            card.fill
                              ? {
                                  objectPosition: `${card.focus?.x ?? 50}% ${card.focus?.y ?? FILL_FOCUS_Y}%`,
                                }
                              : undefined
                          }
                          onPointerDown={(event) => startReframe(event, card)}
                        />
                      </div>
                    ) : (
                      <blockquote style={cardTextStyle(card)}>
                        {card.body}
                      </blockquote>
                    )}
                    {card.caption && (
                      <p className="card-caption">{card.caption}</p>
                    )}
                    {card.goal_id && (
                      <a className="goal-link" href="#/plano">
                        {
                          store.data.goals.find(
                            (goal) => goal.id === card.goal_id,
                          )?.title
                        }
                      </a>
                    )}
                    {activeCardId === card.id && (
                      <ItemToolbar
                        label={
                          card.kind === "image"
                            ? "Opções da foto"
                            : "Opções do texto"
                        }
                        below={
                          position < columnsOf(store.data.profile.template)
                        }
                        hint={
                          card.fill
                            ? "Arraste a foto para escolher a parte que aparece."
                            : undefined
                        }
                      >
                        {card.kind === "image" && card.asset_id && (
                          <>
                            <button
                              type="button"
                              className="item-toolbar-button"
                              disabled={action.pending}
                              onClick={() => setCropId(card.id)}
                            >
                              <CropIcon size={16} aria-hidden="true" /> Recortar
                            </button>
                            <FrameMenu
                              fromLayout
                              value={card.frame}
                              disabled={action.pending}
                              onChange={(frame) =>
                                void updateCard(
                                  card,
                                  { frame },
                                  "Moldura trocada.",
                                )
                              }
                            />
                            <button
                              type="button"
                              className="item-toolbar-button"
                              aria-pressed={!!card.fill}
                              disabled={action.pending}
                              title={
                                card.fill
                                  ? "Mostrar a foto inteira, sem cortar"
                                  : "Ocupar todo o espaço do cartão"
                              }
                              onClick={() =>
                                void updateCard(
                                  card,
                                  card.fill
                                    ? { fill: undefined, focus: undefined }
                                    : { fill: true },
                                  card.fill
                                    ? "A foto aparece inteira."
                                    : "Arraste a foto para escolher a parte que aparece.",
                                )
                              }
                            >
                              {card.fill ? (
                                <>
                                  <Shrink size={16} aria-hidden="true" /> Foto
                                  inteira
                                </>
                              ) : (
                                <>
                                  <Expand size={16} aria-hidden="true" />{" "}
                                  Preencher
                                </>
                              )}
                            </button>
                          </>
                        )}
                        {card.kind === "quote" && (
                          <TextStyleMenu
                            value={card}
                            disabled={action.pending}
                            onChange={(patch) =>
                              void updateCard(card, patch, "Texto atualizado.")
                            }
                          />
                        )}
                        <button
                          type="button"
                          className="item-toolbar-button"
                          aria-label={`Editar cartão ${position + 1}`}
                          onClick={() => setEditor(card)}
                        >
                          <Pencil size={16} aria-hidden="true" />{" "}
                          {card.kind === "image" ? "Legenda" : "Editar texto"}
                        </button>
                        <button
                          className="item-toolbar-button drag-handle"
                          type="button"
                          aria-label={`Arrastar recorte ${position + 1}`}
                          title="Arraste até outro espaço"
                          onPointerDown={(event) =>
                            pointerDown(event, { kind: "card", id: card.id })
                          }
                          onPointerMove={pointerMove}
                          onPointerUp={pointerUp}
                          onPointerCancel={() => {
                            dragged.current = null;
                            setPointerDrag(false);
                            setHover(null);
                          }}
                        >
                          <Grip size={16} aria-hidden="true" />
                        </button>
                        <button
                          className="item-toolbar-button"
                          type="button"
                          aria-label={`Mover recorte ${position + 1} para trás`}
                          title="Mover para o espaço anterior"
                          disabled={position === 0 || action.pending}
                          onClick={() =>
                            place({ kind: "card", id: card.id }, position - 1)
                          }
                        >
                          <ArrowLeft size={16} aria-hidden="true" />
                        </button>
                        <button
                          className="item-toolbar-button"
                          type="button"
                          aria-label={`Mover recorte ${position + 1} para frente`}
                          title="Mover para o próximo espaço"
                          disabled={position >= 39 || action.pending}
                          onClick={() =>
                            place({ kind: "card", id: card.id }, position + 1)
                          }
                        >
                          <ArrowRight size={16} aria-hidden="true" />
                        </button>
                        <button
                          className="item-toolbar-button"
                          type="button"
                          aria-label={`Retirar recorte ${position + 1} do mural`}
                          title="Tirar da folha"
                          onClick={() => removeCard(card)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </ItemToolbar>
                    )}
                  </article>
                ) : (
                  <div className="empty-slot-wrap">
                    <button
                      className="empty-slot"
                      aria-label={
                        selection
                          ? `Colocar no espaço ${position + 1}`
                          : `Adicionar ao espaço ${position + 1}`
                      }
                      aria-expanded={
                        selection ? undefined : choiceSlot === position
                      }
                      onClick={() => {
                        if (selection) place(selection, position);
                        else
                          setChoiceSlot(
                            choiceSlot === position ? null : position,
                          );
                      }}
                    >
                      <span className="slot-label">
                        <Plus size={18} />
                        {selection ? "Colocar aqui" : "Adicionar"}
                      </span>
                    </button>
                    {choiceSlot === position && !selection && (
                      <div
                        className="slot-choice"
                        role="group"
                        aria-label={`O que colocar no espaço ${position + 1}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setChoiceSlot(null);
                            if (store.data.gallery.length)
                              setPickSlot(position);
                            else {
                              uploadSlot.current = position;
                              fileInput.current?.click();
                            }
                          }}
                        >
                          <ImagePlus size={17} aria-hidden="true" /> Foto
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setChoiceSlot(null);
                            setQuoteSlot(position);
                            setEditor("quote");
                          }}
                        >
                          <Quote size={17} aria-hidden="true" /> Frase
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {selection && card && (
                  <button
                    className="place-overlay"
                    aria-label={`Posicionar no espaço ${position + 1}`}
                    onClick={() => place(selection, position)}
                  >
                    Colocar aqui
                  </button>
                )}
              </div>
            );
          })}
          <div className="template-overlay" ref={setOverlay} />
        </div>
        <FreeMural
          store={store}
          overlay={overlay}
          deselection={deselection + dismiss * 1000}
          library={library}
          inspector={inspector}
          closeMobileSidebar={closeMobileSidebar}
          showInspector={showInspector}
          openTool={openTool}
          onContext={(context) => {
            setActiveCard(null);
            onContext?.(context);
          }}
        />
        <div className="toolbar">
          <button
            className="text-button"
            disabled={slotCount >= 40}
            onClick={() => setExtraSlots((value) => value + 6)}
          >
            <Plus size={17} /> Mais espaços para fotos
          </button>
          <button
            className="icon-button mural-icon-action"
            aria-label="Baixar esta página em PNG"
            title="Baixar esta página em PNG"
            disabled={
              (!cards.length &&
                !store.data.free_items.some((item) => item.kind !== "photo")) ||
              action.pending
            }
            onClick={() =>
              void action.run(
                () => exportMural(store.data, store.repository),
                "Mural preparado para download.",
              )
            }
          >
            <Download size={22} aria-hidden="true" />
          </button>
          <button
            aria-label="Compartilhar"
            title="Compartilhar"
            className="icon-button mural-icon-action"
            disabled={
              (!cards.length &&
                !store.data.free_items.some((item) => item.kind !== "photo")) ||
              action.pending
            }
            onClick={() =>
              void action.run(
                async () =>
                  shareImage(
                    await renderMural(store.data, store.repository),
                    "meu-mural-dos-sonhos.png",
                    "Esse é o meu mural dos sonhos ✨",
                  ),
                shareMessage,
              )
            }
          >
            <Share2 size={22} aria-hidden="true" />
          </button>
        </div>
        {!cards.length &&
          !store.data.free_items.some((item) => item.kind !== "photo") && (
            <p className="small muted">
              Coloque uma foto ou um texto na página para poder baixar a imagem.
            </p>
          )}
        <p className="small muted mural-backup-hint">
          Suas fotos ficam só neste aparelho.
        </p>
        <a href="#/ajustes" className="button secondary mural-backup-link">
          Guardar uma cópia
        </a>
      </section>
      {editor && (
        <CardEditor
          store={store}
          card={editor === "quote" ? null : editor}
          position={editor === "quote" ? quoteSlot : undefined}
          onClose={() => {
            setEditor(null);
            setQuoteSlot(undefined);
          }}
        />
      )}
      {cropping?.asset_id && (
        <CropEditor
          assetId={cropping.asset_id}
          repository={store.repository}
          crop={cropping.crop}
          shape={cropping.shape}
          pending={action.pending}
          note="Na folha, a foto recortada fica centralizada no espaço do cartão."
          onClose={() => setCropId(null)}
          onApply={(cut) => applyCut(cropping, cut)}
        />
      )}
    </div>
  );
}
