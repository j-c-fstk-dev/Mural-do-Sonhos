import type { EditContext } from "./EditorDock";
import { createPortal } from "react-dom";
import { useAction } from "../data/useAction";
import { useRef, useState, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Grip,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  Quote,
  Trash2,
  X,
} from "lucide-react";
import {
  exportMural,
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
import { isCut, type Crop, type CropShape } from "../data/crop";
import { CropEditor } from "./CropEditor";
import { FreeMural } from "./FreeMural";
import { Feedback, Modal, Submit, type ScreenProps } from "../components/ui";
type Placement = { kind: "photo" | "card"; id: string };
function CardEditor({
  store,
  card,
  onClose,
}: ScreenProps & { card: Card | null; onClose: () => void }) {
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
                  const position = Array.from(
                    { length: 40 },
                    (_, index) => index,
                  ).find(
                    (index) =>
                      !data.cards.some((row) => row.position === index),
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
  sidebar,
  inspector,
  closeMobileSidebar,
  showInspector,
  onContext,
}: ScreenProps & {
  sidebar: HTMLElement | null;
  inspector: HTMLElement | null;
  closeMobileSidebar: () => void;
  showInspector: () => void;
  onContext?: (context: EditContext) => void;
}) {
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [deselection, setDeselection] = useState(0);
  const [activeCardId, setActiveCard] = useState<string | null>(null);
  const [editor, setEditor] = useState<Card | "quote" | null>(null);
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
  function activateCard(card: Card) {
    setActiveCard(card.id);
    setDeselection((value) => value + 1);
    if (!onContext) showInspector();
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
        sidebar={sidebar}
        inspector={inspector}
        closeMobileSidebar={closeMobileSidebar}
        showInspector={showInspector}
        onContext={onContext}
      />
    );

  return (
    <div className="template-workspace">
      {inspector &&
        activeCard &&
        createPortal(
          <div className="book-tool" data-dock-group="card">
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
              data-dock-field="card"
              onClick={() => setEditor(activeCard)}
            >
              Abrir editor do cartão
            </button>
            <div data-dock-field="layers" className="book-compact-buttons">
              <button
                type="button"
                disabled={activeCard.position === 0 || action.pending}
                onClick={() =>
                  place(
                    { kind: "card", id: activeCard.id },
                    activeCard.position - 1,
                  )
                }
              >
                Mover para trás
              </button>
              <button
                type="button"
                disabled={activeCard.position >= 39 || action.pending}
                onClick={() =>
                  place(
                    { kind: "card", id: activeCard.id },
                    activeCard.position + 1,
                  )
                }
              >
                Mover para frente
              </button>
            </div>
            <button
              type="button"
              data-dock-field="remove"
              onClick={() => removeCard(activeCard)}
            >
              Tirar cartão da folha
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
      {sidebar &&
        createPortal(
          <div className="book-gallery" data-guide="photos">
            <h2>
              <Images size={20} /> Suas fotos
            </h2>
            <p className="small muted">
              Toque em uma foto e depois em um espaço da folha. Você também pode
              arrastar.
            </p>
            <button
              className="upload-button"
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
            <div>
              <button
                className="text-button"
                onClick={() => setEditor("quote")}
                disabled={cards.length >= 40}
              >
                <Quote size={17} /> Adicionar frase
              </button>
            </div>
            <div>
              <a className="small" href="#/prompts">
                Quer criar uma imagem? →
              </a>
            </div>
          </div>,
          sidebar,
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
            if (event.target === event.currentTarget) {
              setActiveCard(null);
              setDeselection((value) => value + 1);
              onContext?.("paper");
            }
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
                    data-frame={
                      card.kind === "image"
                        ? (card.frame ??
                          (store.data.profile.template === "polaroid"
                            ? "polaroid"
                            : "plain"))
                        : undefined
                    }
                    data-active-card={!!onContext && activeCardId === card.id}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        activateCard(card);
                      }
                    }}
                    onClick={(event) => {
                      if (!(event.target as HTMLElement).closest("button, a"))
                        activateCard(card);
                    }}
                    draggable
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
                      <PhotoImage
                        assetId={card.asset_id}
                        repository={store.repository}
                        alt={card.body}
                        crop={card.crop}
                        shape={card.shape}
                        className={
                          isCut(card.crop, card.shape) ? "photo-cut" : ""
                        }
                      />
                    ) : (
                      <blockquote>{card.body}</blockquote>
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
                    <div className="card-tools">
                      <button
                        className="drag-handle icon-button"
                        aria-label={`Arrastar recorte ${position + 1}`}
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
                        <Grip size={17} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Mover recorte ${position + 1} para trás`}
                        disabled={position === 0 || action.pending}
                        onClick={() =>
                          place({ kind: "card", id: card.id }, position - 1)
                        }
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Mover recorte ${position + 1} para frente`}
                        disabled={position >= 39 || action.pending}
                        onClick={() =>
                          place({ kind: "card", id: card.id }, position + 1)
                        }
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Editar cartão ${position + 1}`}
                        onClick={() => setEditor(card)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Retirar recorte ${position + 1} do mural`}
                        onClick={() => {
                          removeCard(card);
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </article>
                ) : (
                  <button
                    className="empty-slot"
                    aria-label={`Adicionar foto ao espaço ${position + 1}`}
                    onClick={() => {
                      if (selection) place(selection, position);
                      else if (store.data.gallery.length) setPickSlot(position);
                      else {
                        uploadSlot.current = position;
                        fileInput.current?.click();
                      }
                    }}
                  >
                    <span className="slot-label">
                      <Plus size={18} />
                      {selection ? "Colocar aqui" : "Adicionar foto"}
                    </span>
                  </button>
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
          deselection={deselection}
          sidebar={sidebar}
          inspector={inspector}
          closeMobileSidebar={closeMobileSidebar}
          showInspector={showInspector}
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
            <Download size={17} /> Baixar esta página em PNG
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
          onClose={() => setEditor(null)}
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
