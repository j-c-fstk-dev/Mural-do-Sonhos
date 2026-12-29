import { boardHeight } from "../data/muralFormat";
import type { EditContext } from "./EditorDock";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Crop as CropIcon,
  Download,
  Palette,
  Pencil,
  Layers,
  Lock,
  LockOpen,
  RotateCw,
  Shapes,
  Share2,
  Trash2,
  Type,
} from "lucide-react";
import { shareImage, shareMessage } from "../data/share";
import { PhotoFrameField } from "../components/PhotoFrameField";
import {
  alignDraggedItem,
  alignmentTargets,
  type AlignmentGuide,
} from "../data/alignment";
import { freePhotoRatio } from "../data/autoMural";
import { LocalImage } from "../components/LocalImage";
import { PhotoImage } from "../components/PhotoImage";
import { cutRatio, isCut } from "../data/crop";
import { CropEditor } from "./CropEditor";
import { FrameMenu, ItemToolbar, type LibrarySlots } from "./ItemToolbar";
import type { EditTool } from "./EditorDock";
import { Feedback, type ScreenProps } from "../components/ui";
import {
  BOARD_WIDTH,
  drawShape,
  drawText,
  exportFreeMural,
  renderFreeMural,
  fitItem,
  initialPlacement,
  itemHeight,
  MIN_ITEM_WIDTH,
} from "../data/freeBoard";
import { importGalleryPhotos, removeGalleryPhoto } from "../data/media";
import {
  FREE_ITEM_LIMIT,
  makeId,
  type FreeItem,
  type PhotoFrame,
} from "../data/model";
import { fonts, shapes } from "../data/paper";
import { getSticker, stickerCollections } from "../data/stickers";
import { useAction } from "../data/useAction";
import "./FreeMural.css";

type PhotoItem = Extract<FreeItem, { kind: "photo" }>;
type TextItem = Extract<FreeItem, { kind: "text" }>;
type ShapeItem = Extract<FreeItem, { kind: "shape" }>;
type Content =
  | Pick<PhotoItem, "kind" | "asset_id" | "frame">
  | { kind: "sticker"; sticker: string }
  | Pick<ShapeItem, "kind" | "shape" | "color">
  | Pick<
      TextItem,
      | "kind"
      | "body"
      | "font"
      | "fontSize"
      | "color"
      | "bold"
      | "underline"
      | "list"
      | "align"
      | "curve"
      | "backgroundMode"
      | "backgroundColor"
    >;
type Geometry = Pick<FreeItem, "x" | "y" | "width" | "height" | "rotation">;
type Handle =
  "move" | "rotate" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Drag = {
  /** Shift held: the photo's proportion rule is turned around. */
  invert?: boolean;
  pointer: number;
  item: FreeItem;
  handle: Handle;
  x: number;
  y: number;
  moved: boolean;
  targets?: ReturnType<typeof alignmentTargets>;
};
const corners = ["ne", "se", "sw", "nw"] as const;
const roundCut = (item: PhotoItem) => !!item.shape && item.shape !== "rect";
/** width / height a photo should have: its own, or its cut part's. */
function photoRatio(item: PhotoItem, size: { width: number; height: number }) {
  if (item.frame === "polaroid" && !roundCut(item) && !item.crop)
    return freePhotoRatio({ id: item.asset_id, ...size }, item.frame);
  return clamp(cutRatio(size, item.crop), 0.18, 5.6);
}
/** A photo keeps its proportion unless the person freed it. */
const keepsRatio = (item: FreeItem) =>
  item.kind === "photo" && !item.freeAspect;
const handles: Exclude<Handle, "rotate" | "move">[] = [
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
];
const arrows = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
} as const;
const normalizeAngle = (angle: number) =>
  ((((angle + 180) % 360) + 360) % 360) - 180;
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

function transformItem(
  drag: Drag,
  x: number,
  y: number,
  pageHeight: number,
): FreeItem {
  const { item, handle } = drag;
  const dx = x - drag.x;
  const dy = y - drag.y;
  if (handle === "move")
    return fitItem(item, item.x + dx, item.y + dy, item.width, pageHeight);
  const height = itemHeight(item);
  const centerX = item.x + item.width / 2;
  const centerY = item.y + height / 2;
  if (handle === "rotate") {
    const start = Math.atan2(drag.y - centerY, drag.x - centerX);
    const end = Math.atan2(y - centerY, x - centerX);
    return {
      ...item,
      rotation: normalizeAngle(
        Math.round(item.rotation + ((end - start) * 180) / Math.PI),
      ),
    };
  }
  const radians = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const localX = dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;
  const horizontal = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const vertical = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;
  const locked =
    keepsRatio(item) !== !!drag.invert && horizontal !== 0 && vertical !== 0;
  let width = clamp(
    item.width + localX * horizontal,
    MIN_ITEM_WIDTH,
    BOARD_WIDTH,
  );
  let resized: FreeItem;
  if (locked) {
    // Grow along the diagonal, so both sides change together.
    const wanted = item.width + localX * horizontal;
    const tall = height + localY * vertical;
    const scale =
      (wanted * item.width + tall * height) /
      (item.width * item.width + height * height);
    const ratio = item.width / height;
    width = clamp(
      item.width * scale,
      Math.max(MIN_ITEM_WIDTH, 16 * ratio),
      Math.min(BOARD_WIDTH, pageHeight * ratio),
    );
    resized = {
      ...item,
      width,
      height: item.height === undefined ? undefined : width / ratio,
    };
  } else
    resized =
      item.kind === "text"
        ? { ...item, width }
        : {
            ...item,
            width,
            height: clamp(height + localY * vertical, 16, pageHeight),
          };
  const resizedHeight = itemHeight(resized);
  const shiftX = ((width - item.width) * horizontal) / 2;
  const shiftY =
    ((resizedHeight - height) * (item.kind === "text" ? 1 : vertical)) / 2;
  return fitItem(
    resized,
    centerX + shiftX * cos - shiftY * sin - width / 2,
    centerY + shiftX * sin + shiftY * cos - resizedHeight / 2,
    resized.width,
    pageHeight,
  );
}

function PaintedItem({
  item,
  fontsReady,
}: {
  item: TextItem | ShapeItem;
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

function InlineText({
  item,
  done,
}: {
  item: TextItem;
  done: (body?: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);

  function finish(save: boolean) {
    if (finished.current) return;
    finished.current = true;
    done(save ? field.current?.value : undefined);
  }

  return (
    <div
      className="book-inline-text"
      data-up={item.y > 550}
      data-left={item.x > 600}
    >
      <textarea
        ref={field}
        defaultValue={item.body}
        maxLength={1000}
        aria-label="Escreva na folha"
        onBlur={(event) => {
          if (!event.currentTarget.parentElement?.contains(event.relatedTarget))
            finish(true);
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" ||
            (event.key === "Enter" && (event.ctrlKey || event.metaKey))
          ) {
            event.preventDefault();
            finish(event.key === "Enter");
          }
        }}
      />
      <button
        type="button"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => finish(true)}
      >
        Pronto
      </button>
      <button
        type="button"
        className="text-button"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => finish(false)}
      >
        Cancelar
      </button>
    </div>
  );
}

function TextEditor({
  item,
  update,
  previewBody,
}: {
  item: TextItem;
  update: (patch: Partial<TextItem>) => void;
  previewBody: (body: string | null) => void;
}) {
  return (
    <div className="book-text-controls">
      <label data-dock-field="body">
        O que está escrito
        <textarea
          defaultValue={item.body}
          rows={4}
          maxLength={1000}
          onChange={(event) => previewBody(event.currentTarget.value)}
          onBlur={(event) => {
            previewBody(null);
            if (event.currentTarget.value !== item.body)
              update({ body: event.currentTarget.value });
          }}
        />
      </label>
      <label data-dock-field="font">
        Letra do texto
        <select
          value={item.font}
          onChange={(event) =>
            update({ font: event.target.value as TextItem["font"] })
          }
        >
          {Object.entries(fonts).map(([key, font]) => (
            <option key={key} value={key}>
              {font.label}
            </option>
          ))}
        </select>
      </label>
      <div className="book-field-grid">
        <label data-dock-field="size">
          Tamanho da letra
          <input
            type="number"
            min={10}
            max={120}
            key={item.fontSize}
            defaultValue={item.fontSize}
            onBlur={(event) => {
              const input = event.currentTarget;
              const number = input.valueAsNumber;
              const size = Number.isFinite(number)
                ? clamp(number, 10, 120)
                : item.fontSize;
              input.value = String(size);
              if (size !== item.fontSize) update({ fontSize: size });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape")
                event.currentTarget.value = String(item.fontSize);
            }}
          />
        </label>
        <label data-dock-field="color">
          Cor do texto{" "}
          <input
            type="color"
            value={item.color}
            onChange={(event) => update({ color: event.target.value })}
          />
        </label>
      </div>
      <label data-dock-field="style">
        Fundo do texto
        <select
          value={item.backgroundMode}
          onChange={(event) =>
            update({
              backgroundMode: event.target.value as TextItem["backgroundMode"],
            })
          }
        >
          <option value="transparent">Transparente</option>
          <option value="filled">Preenchido</option>
        </select>
      </label>
      {item.backgroundMode === "filled" && (
        <label data-dock-field="style">
          Cor do fundo do texto
          <input
            type="color"
            value={item.backgroundColor}
            onChange={(event) =>
              update({ backgroundColor: event.target.value })
            }
          />
        </label>
      )}
      <div className="book-compact-buttons" data-dock-field="style">
        <button
          className="text-button"
          type="button"
          aria-pressed={item.bold}
          onClick={() => update({ bold: !item.bold })}
        >
          <b>Negrito</b>
        </button>
        <button
          className="text-button"
          type="button"
          aria-pressed={item.underline}
          onClick={() => update({ underline: !item.underline })}
        >
          <u>Sublinhado</u>
        </button>
      </div>
      <div
        className="book-compact-buttons book-text-align"
        role="group"
        aria-label="Alinhamento do texto"
        data-dock-field="style"
      >
        {(
          [
            ["left", "À esquerda", AlignLeft],
            ["center", "No centro", AlignCenter],
            ["right", "À direita", AlignRight],
          ] as const
        ).map(([align, name, Icon]) => (
          <button
            key={align}
            className="text-button"
            type="button"
            aria-label={`Alinhar ${name.toLowerCase()}`}
            title={`Alinhar ${name.toLowerCase()}`}
            aria-pressed={item.align === align}
            onClick={() => update({ align })}
          >
            <Icon size={19} aria-hidden="true" />
          </button>
        ))}
      </div>
      <label data-dock-field="style">
        Lista
        <select
          value={item.list}
          onChange={(event) =>
            update({ list: event.target.value as TextItem["list"] })
          }
        >
          <option value="none">Sem lista</option>
          <option value="bullet">Com bolinhas</option>
          <option value="numbered">Numerada</option>
        </select>
      </label>
      <label data-dock-field="style">
        Curvar o texto
        <input
          type="range"
          min={-100}
          max={100}
          step={5}
          value={item.curve}
          onChange={(event) => update({ curve: event.target.valueAsNumber })}
        />
        <output aria-hidden="true">{item.curve}</output>
      </label>
    </div>
  );
}

export function FreeMural({
  store,
  library,
  inspector,
  closeMobileSidebar,
  showInspector,
  onContext,
  overlay,
  deselection = 0,
  openTool,
}: ScreenProps & {
  openTool?: (context: EditContext, tool: EditTool) => void;
  overlay?: HTMLElement | null;
  deselection?: number;
  /** Where the editor panel shows the photos and the texts. */
  library: LibrarySlots;
  inspector: HTMLElement | null;
  closeMobileSidebar: () => void;
  showInspector: () => void;
  onContext?: (context: EditContext) => void;
}) {
  const [selection, setSelection] = useState<{
    id: string | null;
    version: number;
  }>();
  const selectedId = selection?.version === deselection ? selection.id : null;
  function select(id: string | null) {
    setSelection({ id, version: deselection });
  }
  const [category, setCategory] = useState(0);
  const [fontsReady, setFontsReady] = useState(false);
  const [newFrame, setNewFrame] = useState<PhotoFrame>();
  const [inlineId, setInlineId] = useState<string | null>(null);
  const [cropId, setCropId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState<{
    id: string;
    body: string;
  } | null>(null);
  const [preview, setPreview] = useState<{
    item: FreeItem;
    guides: AlignmentGuide[];
  } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const draggedClick = useRef(false);
  const action = useAction();
  const isTemplate = overlay !== undefined;
  const pageHeight = boardHeight(store.data.paper.orientation);
  const items = isTemplate
    ? store.data.free_items.filter((item) => item.kind !== "photo")
    : store.data.free_items;
  const selectedIndex = items.findIndex((item) => item.id === selectedId);
  const selected = items[selectedIndex];
  const selectedPhoto = selected?.kind === "photo" ? selected.asset_id : null;
  const [photoSize, setPhotoSize] = useState<{
    id: string;
    width: number;
    height: number;
  } | null>(null);
  useEffect(() => {
    if (!selectedPhoto) return;
    let live = true;
    void store.repository.asset(selectedPhoto).then((asset) => {
      if (live && asset)
        setPhotoSize({
          id: asset.id,
          width: asset.width,
          height: asset.height,
        });
    });
    return () => {
      live = false;
    };
  }, [selectedPhoto, store.repository]);
  const stretched =
    selected?.kind === "photo" &&
    photoSize?.id === selected.asset_id &&
    Math.abs(
      selected.width / itemHeight(selected) / photoRatio(selected, photoSize) -
        1,
    ) > 0.02;
  const cropping = items.find(
    (item): item is PhotoItem => item.id === cropId && item.kind === "photo",
  );

  /** Gives the photo back the shape of the photo, keeping its width. */
  function restoreRatio() {
    if (selected?.kind !== "photo" || photoSize?.id !== selected.asset_id)
      return;
    const ratio = photoRatio(selected, photoSize);
    update(selected, {
      width: selected.width,
      height: clamp(selected.width / ratio, 16, pageHeight),
    });
  }

  function applyCut(item: PhotoItem, cut: Pick<PhotoItem, "crop" | "shape">) {
    void action
      .run(
        async () => {
          const asset = await store.repository.asset(item.asset_id);
          if (!asset) throw new Error("Imagem não encontrada.");
          const ratio = photoRatio({ ...item, ...cut }, asset);
          // Keep about the same area on the page, in the new proportion.
          const area = item.width * itemHeight(item);
          const width = clamp(
            Math.sqrt(area * ratio),
            MIN_ITEM_WIDTH,
            Math.min(BOARD_WIDTH, pageHeight * ratio),
          );
          const height = clamp(width / ratio, 16, pageHeight);
          const centerX = item.x + item.width / 2;
          const centerY = item.y + itemHeight(item) / 2;
          await store.mutate((data) => {
            const current = data.free_items.find(
              (entry): entry is PhotoItem =>
                entry.id === item.id && entry.kind === "photo",
            );
            if (!current) return;
            current.crop = cut.crop;
            current.shape = cut.shape;
            if (!cut.crop) delete current.crop;
            if (!cut.shape) delete current.shape;
            Object.assign(
              current,
              fitItem(
                { ...current, width, height },
                centerX - width / 2,
                centerY - height / 2,
                width,
                pageHeight,
              ),
            );
          });
        },
        cut.crop || cut.shape ? "Recorte aplicado." : "Recorte retirado.",
      )
      .then((ok) => {
        if (ok) setCropId(null);
      });
  }
  const full = store.data.free_items.length >= FREE_ITEM_LIMIT;

  useEffect(() => {
    let live = true;
    const loads = Object.values(fonts).flatMap(({ family }) =>
      [400, 700].map((weight) =>
        document.fonts.load(`${weight} 30px ${family}`, "Ação e sonhos"),
      ),
    );
    void Promise.allSettled(loads).then(() => {
      if (live) setFontsReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  function previewItem(item: FreeItem) {
    if (preview?.item.id === item.id) return preview.item;
    if (item.kind === "text" && draftText?.id === item.id)
      return fitItem(
        { ...item, body: draftText.body },
        item.x,
        item.y,
        item.width,
        pageHeight,
      );
    return item;
  }

  function label(item: FreeItem) {
    switch (item.kind) {
      case "photo":
        return (
          store.data.gallery.find((photo) => photo.id === item.asset_id)
            ?.label || "Foto"
        );
      case "text":
        return item.body.trim() || "Texto vazio";
      case "shape":
        return shapes[item.shape].label;
      case "sticker":
        return getSticker(item.sticker)?.label || "Figurinha";
    }
  }

  function add(content: Content, at?: { x: number; y: number }) {
    const id = makeId();
    void action
      .run(async () => {
        const asset =
          content.kind === "photo"
            ? await store.repository.asset(content.asset_id)
            : undefined;
        if (content.kind === "photo" && !asset)
          throw new Error("Imagem não encontrada.");
        const stickerRatio =
          content.kind === "sticker"
            ? getSticker(content.sticker)?.ratio
            : undefined;
        const ratio = asset
          ? freePhotoRatio(
              asset,
              content.kind === "photo" ? content.frame : undefined,
            )
          : 1;
        const width =
          content.kind === "photo"
            ? clamp(320 * ratio, MIN_ITEM_WIDTH, 360)
            : content.kind === "text"
              ? 365
              : stickerRatio
                ? clamp(170 * stickerRatio, MIN_ITEM_WIDTH, 170)
                : 170;
        const item = {
          ...content,
          id,
          x: 0,
          y: 0,
          rotation: 0,
          width,
          height: asset
            ? clamp(width / ratio, 16, pageHeight)
            : stickerRatio
              ? clamp(width / stickerRatio, 16, 170)
              : undefined,
        };
        await store.mutate((data) => {
          if (data.free_items.length >= FREE_ITEM_LIMIT)
            throw new Error("O limite desta página foi atingido.");
          data.free_items.push(
            at
              ? {
                  ...item,
                  // Centered where the photo was dropped, inside the page.
                  x: clamp(at.x - item.width / 2, 0, BOARD_WIDTH - item.width),
                  y: clamp(
                    at.y - (item.height ?? item.width) / 2,
                    0,
                    Math.max(0, pageHeight - (item.height ?? item.width)),
                  ),
                }
              : initialPlacement(
                  item,
                  data.free_items.filter(
                    (entry) => !isTemplate || entry.kind !== "photo",
                  ),
                  pageHeight,
                ),
          );
        });
      })
      .then((ok) => {
        if (ok) {
          select(id);
          onContext?.(content.kind);
          closeMobileSidebar();
          if (content.kind === "text") showInspector();
        }
      });
  }

  function addText(kind: "text" | "title" | "list") {
    add({
      kind: "text",
      body:
        kind === "title"
          ? "Viagem à praia"
          : kind === "list"
            ? "Escolher uma praia\nJuntar fotos\nPlanejar a viagem"
            : "Quero aprender a surfar.",
      font: kind === "title" ? "display" : "sans",
      fontSize: kind === "title" ? 48 : 28,
      color: "#493741",
      backgroundMode: "transparent",
      backgroundColor: "#f7e6b9",
      bold: kind === "title",
      underline: false,
      list: kind === "list" ? "bullet" : "none",
      align: "left",
      curve: 0,
    });
  }

  function update(
    item: FreeItem,
    patch:
      | Partial<Geometry>
      | Partial<TextItem>
      | Partial<ShapeItem>
      | Partial<PhotoItem>,
  ) {
    void action.run(() =>
      store.mutate((data) => {
        const current = data.free_items.find((entry) => entry.id === item.id);
        if (current && keepsRatio(current) && current.height !== undefined) {
          // A size typed in keeps the photo's proportion.
          const ratio = current.width / current.height;
          if ("width" in patch && !("height" in patch) && patch.width)
            patch = { ...patch, height: patch.width / ratio };
          else if ("height" in patch && !("width" in patch) && patch.height)
            patch = { ...patch, width: patch.height * ratio };
        }
        if (current)
          Object.assign(
            current,
            patch,
            fitItem(
              { ...current, ...patch } as FreeItem,
              patch.x ?? current.x,
              patch.y ?? current.y,
              patch.width ?? current.width,
              pageHeight,
            ),
          );
      }),
    );
  }

  function removeItem(item: FreeItem) {
    void action
      .run(() =>
        store.mutate((data) => {
          data.free_items = data.free_items.filter(
            (entry) => entry.id !== item.id,
          );
        }),
      )
      .then((ok) => {
        if (ok) {
          select(null);
          onContext?.("paper");
        }
      });
  }
  function reorder(offset: number) {
    if (!selected) return;
    void action.run(() =>
      store.mutate((data) => {
        const index = data.free_items.findIndex(
          (item) => item.id === selected.id,
        );
        const neighborId = items[selectedIndex + offset]?.id;
        const neighbor = data.free_items.findIndex(
          (item) => item.id === neighborId,
        );
        if (index < 0 || neighbor < 0) return;
        [data.free_items[index], data.free_items[neighbor]] = [
          data.free_items[neighbor],
          data.free_items[index],
        ];
      }),
    );
  }

  function keyMove(event: KeyboardEvent<HTMLButtonElement>, item: FreeItem) {
    const delta = arrows[event.key as keyof typeof arrows];
    if (!delta) return;
    event.preventDefault();
    if (action.pending) return;
    const step = event.shiftKey ? 30 : 6;
    update(item, { x: item.x + delta[0] * step, y: item.y + delta[1] * step });
  }

  function point(event: PointerEvent<HTMLButtonElement>) {
    const rect = board.current!.getBoundingClientRect();
    const scaleX = BOARD_WIDTH / rect.width;
    const scaleY = pageHeight / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
      scaleX,
      scaleY,
    };
  }

  function positionPreview(
    current: Drag,
    position: ReturnType<typeof point>,
    pointerType: string,
  ) {
    const item = transformItem(current, position.x, position.y, pageHeight);
    const distance = pointerType === "touch" ? 8 : 5;
    return current.targets
      ? alignDraggedItem(
          item,
          current.targets,
          {
            x: distance * position.scaleX,
            y: distance * position.scaleY,
          },
          pageHeight,
        )
      : { item, guides: [] };
  }

  function start(
    event: PointerEvent<HTMLButtonElement>,
    item: FreeItem,
    handle: Handle,
  ) {
    if (event.button !== 0 || !event.isPrimary || action.pending) return;
    event.stopPropagation();
    draggedClick.current = false;
    select(item.id);
    drag.current = {
      ...point(event),
      pointer: event.pointerId,
      item,
      handle,
      moved: false,
      targets:
        handle === "move"
          ? alignmentTargets(items, item.id, pageHeight)
          : undefined,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointer) return;
    const next = point(event);
    if (
      !current.moved &&
      Math.hypot(next.x - current.x, next.y - current.y) < 4
    )
      return;
    if (!current.moved && current.handle === "move")
      onContext?.(current.item.kind);
    current.moved = true;
    current.invert = event.shiftKey;
    draggedClick.current = true;
    setPreview(positionPreview(current, next, event.pointerType));
  }

  function finish(event: PointerEvent<HTMLButtonElement>, save: boolean) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointer) return;
    drag.current = null;
    setPreview(null);
    current.invert = event.shiftKey;
    if (save && current.moved) {
      const {
        item: { x, y, width, height, rotation },
      } = positionPreview(current, point(event), event.pointerType);
      update(current.item, { x, y, width, height, rotation });
    }
  }

  const pointerEvents = {
    onPointerMove: move,
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) =>
      finish(event, true),
    onPointerCancel: (event: PointerEvent<HTMLButtonElement>) =>
      finish(event, false),
    onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) =>
      finish(event, false),
  };

  function renderSheet(sheet: React.ReactNode) {
    return isTemplate ? overlay && createPortal(sheet, overlay) : sheet;
  }

  return (
    <section
      className="free-mural"
      aria-label={isTemplate ? "Textos e enfeites" : "Editor livre"}
    >
      {!isTemplate &&
        library.photos &&
        createPortal(
          <div className="book-assets" data-guide="photos">
            <>
              <label className="book-upload">
                Escolher fotos do aparelho
                <input
                  data-library-focus
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={action.pending || store.data.gallery.length >= 40}
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    if (files.length)
                      void action.run(() =>
                        importGalleryPhotos(files, store.mutate),
                      );
                  }}
                />
              </label>
              {!store.data.gallery.length && (
                <p className="small muted">Escolha uma foto do seu aparelho.</p>
              )}
              {!!store.data.gallery.length && (
                <PhotoFrameField value={newFrame} onChange={setNewFrame} />
              )}
              <div className="free-photo-picker">
                {store.data.gallery.map((photo) => (
                  <div key={photo.id} className="book-photo">
                    <button
                      className="free-photo-choice"
                      draggable={!full && !action.pending}
                      title="Toque para pôr na folha ou arraste até o lugar"
                      onDragStart={(event) => {
                        event.dataTransfer.setData(
                          "application/x-mural-free",
                          JSON.stringify({ asset_id: photo.id }),
                        );
                        event.dataTransfer.effectAllowed = "copy";
                      }}
                      type="button"
                      aria-label={`Adicionar foto: ${photo.label}`}
                      disabled={full || action.pending}
                      onClick={() =>
                        add({
                          kind: "photo",
                          asset_id: photo.id,
                          frame: newFrame,
                        })
                      }
                    >
                      <LocalImage
                        assetId={photo.id}
                        repository={store.repository}
                        alt=""
                      />
                      <span>{photo.label}</span>
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Excluir foto da galeria: ${photo.label}`}
                      disabled={action.pending}
                      onClick={() => {
                        if (
                          confirm(
                            "Excluir esta foto da galeria e de todas as páginas?",
                          )
                        )
                          void action.run(() =>
                            removeGalleryPhoto(photo.id, store.mutate),
                          );
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          </div>,
          library.photos,
        )}
      {library.text &&
        createPortal(
          <div className="book-assets">
            <section
              className="editor-part"
              data-library="text"
              data-guide="text"
            >
              <h3>Textos</h3>
              <p className="small muted">
                Toque para colocar na folha. Depois, toque no texto para
                escrever.
              </p>
              <div className="book-text-insert">
                <button
                  type="button"
                  data-library-focus
                  disabled={full || action.pending}
                  onClick={() => addText("title")}
                >
                  <strong>Título grande</strong>
                  <span>Viagem à praia</span>
                </button>
                <button
                  type="button"
                  disabled={full || action.pending}
                  onClick={() => addText("text")}
                >
                  <strong>Frase curta</strong>
                  <span>Quero aprender a surfar.</span>
                </button>
                <button
                  type="button"
                  disabled={full || action.pending}
                  onClick={() => addText("list")}
                >
                  <strong>Lista de ideias</strong>
                  <span>• Escolher uma praia</span>
                </button>
              </div>
            </section>
            <section
              className="editor-part"
              data-library="stickers"
              data-guide="stickers"
            >
              <h3>Figurinhas</h3>
              <div className="book-sticker-options">
                <label>
                  Categoria
                  <select
                    data-library-focus
                    value={category}
                    onChange={(event) =>
                      setCategory(Number(event.target.value))
                    }
                  >
                    {stickerCollections.map((collection, index) => (
                      <option key={collection.name} value={index}>
                        {collection.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="free-sticker-picker">
                  {stickerCollections[category].stickers.map((sticker) => (
                    <button
                      key={sticker.id}
                      type="button"
                      disabled={full || action.pending}
                      onClick={() =>
                        add({ kind: "sticker", sticker: sticker.id })
                      }
                    >
                      <img src={sticker.src} alt="" draggable={false} />
                      <span>{sticker.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>,
          library.text,
        )}
      {renderSheet(
        <div
          className={isTemplate ? "template-elements" : "book-paper-fit"}
          data-orientation={store.data.paper.orientation}
        >
          <div
            className="free-paper"
            ref={board}
            data-guide={isTemplate ? undefined : "sheet"}
            aria-label={
              isTemplate ? "Textos e enfeites da folha" : "Área do mural livre"
            }
            data-texture={isTemplate ? undefined : store.data.paper.texture}
            onDragOver={(event) => {
              if (
                !isTemplate &&
                event.dataTransfer.types.includes("application/x-mural-free")
              ) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
              }
            }}
            onDrop={(event) => {
              const raw = event.dataTransfer.getData(
                "application/x-mural-free",
              );
              if (isTemplate || !raw) return;
              event.preventDefault();
              const { asset_id } = JSON.parse(raw) as { asset_id: string };
              const rect = event.currentTarget.getBoundingClientRect();
              add(
                { kind: "photo", asset_id, frame: newFrame },
                {
                  x: ((event.clientX - rect.left) * BOARD_WIDTH) / rect.width,
                  y: ((event.clientY - rect.top) * pageHeight) / rect.height,
                },
              );
            }}
            style={
              isTemplate
                ? undefined
                : { backgroundColor: store.data.paper.background }
            }
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                select(null);
                onContext?.("paper");
              }
            }}
          >
            {!isTemplate && !items.length && (
              <p className="free-empty">
                Comece com uma foto, uma frase ou uma figurinha.
              </p>
            )}
            {items.map((item) => {
              const shown = previewItem(item);
              const sticker =
                shown.kind === "sticker"
                  ? getSticker(shown.sticker)
                  : undefined;
              return (
                <div
                  className="book-element"
                  key={item.id}
                  style={{
                    left: `${(shown.x / BOARD_WIDTH) * 100}%`,
                    top: `${(shown.y / pageHeight) * 100}%`,
                    width: `${(shown.width / BOARD_WIDTH) * 100}%`,
                    height: `${(itemHeight(shown) / pageHeight) * 100}%`,
                    transform: `rotate(${shown.rotation}deg)`,
                  }}
                >
                  <button
                    className={`free-item free-item-${item.kind}`}
                    data-frame={
                      shown.kind === "photo" && !roundCut(shown)
                        ? shown.frame
                        : undefined
                    }
                    data-shape={
                      shown.kind === "photo" && roundCut(shown)
                        ? shown.shape
                        : undefined
                    }
                    type="button"
                    aria-label={`${{ photo: "Foto", text: "Texto", shape: "Forma", sticker: "Figurinha" }[item.kind]}: ${label(item)}`}
                    aria-pressed={selectedId === item.id}
                    onClick={(event) => {
                      if (draggedClick.current && event.detail !== 0) return;
                      select(item.id);
                      onContext?.(item.kind);
                    }}
                    onDoubleClick={() =>
                      item.kind === "text"
                        ? setInlineId(item.id)
                        : item.kind === "photo"
                          ? setCropId(item.id)
                          : showInspector()
                    }
                    onPointerDown={(event) => start(event, item, "move")}
                    onKeyDown={(event) => {
                      if (
                        item.kind === "text" &&
                        (event.key === "F2" || event.key === "Enter")
                      ) {
                        event.preventDefault();
                        select(item.id);
                        setInlineId(item.id);
                      } else keyMove(event, item);
                    }}
                    {...pointerEvents}
                  >
                    {shown.kind === "photo" && (
                      <PhotoImage
                        assetId={shown.asset_id}
                        repository={store.repository}
                        alt=""
                        crop={shown.crop}
                        shape={shown.shape}
                        className={shown.height ? "book-photo-resized" : ""}
                      />
                    )}
                    {(shown.kind === "text" || shown.kind === "shape") && (
                      <PaintedItem item={shown} fontsReady={fontsReady} />
                    )}
                    {sticker && (
                      <img src={sticker.src} alt="" draggable={false} />
                    )}
                  </button>
                </div>
              );
            })}
            {preview?.guides.map(({ axis, position, from, to }) => (
              <div
                key={axis}
                className={`book-alignment-guide guide-${axis}`}
                data-axis={axis}
                aria-hidden="true"
                style={
                  axis === "x"
                    ? {
                        left: `clamp(1px, ${(position / BOARD_WIDTH) * 100}%, calc(100% - 1px))`,
                        top: `${(from / pageHeight) * 100}%`,
                        height: `${((to - from) / pageHeight) * 100}%`,
                      }
                    : {
                        top: `clamp(1px, ${(position / pageHeight) * 100}%, calc(100% - 1px))`,
                        left: `${(from / BOARD_WIDTH) * 100}%`,
                        width: `${((to - from) / BOARD_WIDTH) * 100}%`,
                      }
                }
              />
            ))}
            {selected?.kind === "text" && inlineId === selected.id && (
              <div
                className="book-inline-position"
                style={{
                  left: `${(selected.x / BOARD_WIDTH) * 100}%`,
                  top: `${(selected.y / pageHeight) * 100}%`,
                  width: `${(selected.width / BOARD_WIDTH) * 100}%`,
                }}
              >
                <InlineText
                  key={selected.id}
                  item={selected}
                  done={(body) => {
                    setInlineId(null);
                    if (body !== undefined && body !== selected.body)
                      update(selected, { body });
                  }}
                />
              </div>
            )}
            {selected &&
              inlineId !== selected.id &&
              (() => {
                const shown = previewItem(selected);
                return (
                  <div
                    className="book-transform"
                    aria-label="Mudar tamanho ou girar"
                    style={{
                      left: `${(shown.x / BOARD_WIDTH) * 100}%`,
                      top: `${(shown.y / pageHeight) * 100}%`,
                      width: `${(shown.width / BOARD_WIDTH) * 100}%`,
                      height: `${(itemHeight(shown) / pageHeight) * 100}%`,
                      transform: `rotate(${shown.rotation}deg)`,
                    }}
                  >
                    {(shown.kind === "text"
                      ? (["w", "e"] as const)
                      : keepsRatio(shown)
                        ? corners
                        : handles
                    ).map((handle) => (
                      <button
                        type="button"
                        key={handle}
                        className={`book-handle handle-${handle}`}
                        aria-label={`Redimensionar ${handle}`}
                        tabIndex={-1}
                        onPointerDown={(event) =>
                          start(event, selected, handle)
                        }
                        {...pointerEvents}
                      />
                    ))}
                    <button
                      type="button"
                      className="book-handle handle-rotate"
                      aria-label="Arraste para girar"
                      data-inside={shown.y < 45}
                      tabIndex={-1}
                      onPointerDown={(event) =>
                        start(event, selected, "rotate")
                      }
                      {...pointerEvents}
                    >
                      <RotateCw size={14} />
                    </button>
                  </div>
                );
              })()}
          </div>
          {selected &&
            inlineId !== selected.id &&
            !preview &&
            (() => {
              const shown = previewItem(selected);
              const kind = selected.kind;
              return (
                <div
                  className="free-toolbar-anchor"
                  style={{
                    left: `${(shown.x / BOARD_WIDTH) * 100}%`,
                    top: `${(shown.y / pageHeight) * 100}%`,
                    width: `${(shown.width / BOARD_WIDTH) * 100}%`,
                    height: `${(itemHeight(shown) / pageHeight) * 100}%`,
                  }}
                >
                  <ItemToolbar
                    label={
                      kind === "photo"
                        ? "Opções da foto"
                        : kind === "text"
                          ? "Opções do texto"
                          : kind === "sticker"
                            ? "Opções da figurinha"
                            : "Opções da forma"
                    }
                    // Below the item, away from the turning handle on top; above it
                    // only near the bottom of the sheet.
                    below={shown.y + itemHeight(shown) < pageHeight * 0.78}
                  >
                    {selected.kind === "photo" && (
                      <>
                        <button
                          type="button"
                          className="item-toolbar-button"
                          disabled={action.pending}
                          onClick={() => setCropId(selected.id)}
                        >
                          <CropIcon size={16} aria-hidden="true" /> Recortar
                        </button>
                        <FrameMenu
                          value={selected.frame}
                          disabled={action.pending || roundCut(selected)}
                          onChange={(frame) => update(selected, { frame })}
                        />
                      </>
                    )}
                    {selected.kind === "text" && (
                      <>
                        <button
                          type="button"
                          className="item-toolbar-button"
                          aria-label="Editar texto na folha"
                          onClick={() => setInlineId(selected.id)}
                        >
                          <Pencil size={16} aria-hidden="true" /> Editar texto
                        </button>
                        {openTool && (
                          <button
                            type="button"
                            className="item-toolbar-button"
                            onClick={() => openTool("text", "font")}
                          >
                            <Type size={16} aria-hidden="true" /> Letra e cor
                          </button>
                        )}
                      </>
                    )}
                    {selected.kind === "shape" && openTool && (
                      <button
                        type="button"
                        className="item-toolbar-button"
                        onClick={() => openTool("shape", "color")}
                      >
                        <Palette size={16} aria-hidden="true" /> Cor
                      </button>
                    )}
                    <button
                      type="button"
                      className="item-toolbar-button"
                      title="Trazer para frente"
                      aria-label="Para frente"
                      disabled={
                        action.pending || selectedIndex === items.length - 1
                      }
                      onClick={() => reorder(1)}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="item-toolbar-button"
                      title="Enviar para trás"
                      aria-label="Para trás"
                      disabled={action.pending || selectedIndex === 0}
                      onClick={() => reorder(-1)}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="item-toolbar-button"
                      title="Tirar da folha"
                      aria-label="Tirar da folha"
                      disabled={action.pending}
                      onClick={() => removeItem(selected)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </ItemToolbar>
                </div>
              );
            })()}
        </div>,
      )}
      {!isTemplate && (
        <div className="book-page-actions">
          <button
            aria-label="Baixar esta página em PNG"
            title="Baixar esta página em PNG"
            type="button"
            className="icon-button mural-icon-action"
            disabled={!items.length || action.pending}
            onClick={() =>
              void action.run(
                () => exportFreeMural(store.data, store.repository),
                "Imagem pronta para baixar.",
              )
            }
          >
            <Download size={22} aria-hidden="true" />
          </button>
          <button
            aria-label="Compartilhar"
            title="Compartilhar"
            type="button"
            className="icon-button mural-icon-action"
            disabled={!items.length || action.pending}
            onClick={() =>
              void action.run(
                async () =>
                  shareImage(
                    await renderFreeMural(store.data, store.repository),
                    "meu-mural-dos-sonhos.png",
                    "Esse é o meu mural dos sonhos ✨",
                  ),
                shareMessage,
              )
            }
          >
            <Share2 size={22} aria-hidden="true" />
          </button>
          {!items.length && (
            <p className="small muted">
              Coloque uma foto ou um texto na página para poder baixar a imagem.
            </p>
          )}
        </div>
      )}
      <Feedback action={action} />
      {full && (
        <p className="small muted">
          Esta página está cheia. Abra outra ou tire algo da folha.
        </p>
      )}
      {inspector &&
        createPortal(
          <>
            {selected && (
              <details className="book-tool" data-dock-group="selection" open>
                <summary data-guide="format">
                  Editar o que você escolheu
                </summary>
                {selected.kind === "text" && (
                  <TextEditor
                    key={`${selected.id}:${selected.body}`}
                    item={selected}
                    update={(patch) => update(selected, patch)}
                    previewBody={(body) =>
                      setDraftText(
                        body === null ? null : { id: selected.id, body },
                      )
                    }
                  />
                )}
                {selected.kind === "photo" && (
                  <div data-dock-field="cut" className="book-cut-field">
                    <button
                      type="button"
                      className="secondary"
                      disabled={action.pending}
                      onClick={() => setCropId(selected.id)}
                    >
                      <CropIcon size={17} aria-hidden="true" />{" "}
                      {isCut(selected.crop, selected.shape)
                        ? "Mudar o recorte"
                        : "Recortar e enquadrar"}
                    </button>
                  </div>
                )}
                {selected.kind === "photo" && (
                  <div data-dock-field="frame">
                    {roundCut(selected) ? (
                      <p className="book-cut-note">
                        As molduras aparecem só nos recortes retos.
                      </p>
                    ) : (
                      <PhotoFrameField
                        value={selected.frame}
                        onChange={(frame) => update(selected, { frame })}
                      />
                    )}
                  </div>
                )}
                {selected.kind === "photo" && (
                  <div
                    className="book-compact-buttons book-ratio-field"
                    data-dock-field="dimensions"
                  >
                    <button
                      type="button"
                      className="text-button"
                      aria-pressed={!selected.freeAspect}
                      title="Segure Shift ao puxar um canto para trocar por um momento."
                      onClick={() =>
                        update(selected, { freeAspect: !selected.freeAspect })
                      }
                    >
                      {selected.freeAspect ? (
                        <LockOpen size={17} aria-hidden="true" />
                      ) : (
                        <Lock size={17} aria-hidden="true" />
                      )}{" "}
                      Manter proporção
                    </button>
                    {stretched && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={restoreRatio}
                      >
                        Voltar à proporção da foto
                      </button>
                    )}
                  </div>
                )}
                {selected.kind === "shape" && (
                  <label data-dock-field="color">
                    Cor da forma{" "}
                    <input
                      type="color"
                      value={selected.color}
                      onChange={(event) =>
                        update(selected, { color: event.target.value })
                      }
                    />
                  </label>
                )}
                <div className="book-field-grid" data-dock-field="dimensions">
                  <label>
                    Largura{" "}
                    <input
                      key={`${selected.id}:w`}
                      type="number"
                      min={32}
                      max={1000}
                      value={Math.round(selected.width)}
                      onChange={(event) => {
                        if (event.target.value)
                          update(selected, {
                            width: event.target.valueAsNumber,
                          });
                      }}
                    />
                  </label>
                  {selected.kind !== "text" && (
                    <label>
                      Altura{" "}
                      <input
                        type="number"
                        min={16}
                        max={Math.floor(pageHeight)}
                        value={Math.round(itemHeight(selected))}
                        onChange={(event) => {
                          if (event.target.value)
                            update(selected, {
                              height: clamp(
                                event.target.valueAsNumber,
                                16,
                                pageHeight,
                              ),
                            });
                        }}
                      />
                    </label>
                  )}
                  <label>
                    Girar (graus){" "}
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      value={selected.rotation}
                      onChange={(event) => {
                        if (event.target.value)
                          update(selected, {
                            rotation: clamp(
                              event.target.valueAsNumber,
                              -180,
                              180,
                            ),
                          });
                      }}
                    />
                  </label>
                </div>
              </details>
            )}
            <details
              className="book-tool"
              data-dock-group="layers"
              open={!!onContext || items.length > 0}
            >
              <summary data-guide="layers">
                <Layers size={17} /> Ordem na folha
              </summary>
              {selected && (
                <div className="book-compact-buttons">
                  <button
                    className="text-button"
                    data-dock-field="layers"
                    aria-label="Trazer para frente"
                    disabled={
                      action.pending || selectedIndex === items.length - 1
                    }
                    onClick={() => reorder(1)}
                  >
                    <ArrowUp size={15} /> Frente
                  </button>
                  <button
                    className="text-button"
                    data-dock-field="layers"
                    aria-label="Enviar para trás"
                    disabled={action.pending || selectedIndex === 0}
                    onClick={() => reorder(-1)}
                  >
                    <ArrowDown size={15} /> Trás
                  </button>
                  <button
                    className="icon-button"
                    data-dock-field="remove"
                    aria-label="Remover do mural"
                    disabled={action.pending}
                    onClick={() => removeItem(selected)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
              <ol
                className="free-layer-list"
                data-dock-field="layers"
                aria-label="Da frente para trás"
              >
                {items.toReversed().map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      title={label(item)}
                      aria-pressed={item.id === selectedId}
                      onClick={() => {
                        select(item.id);
                        onContext?.(item.kind);
                      }}
                      onKeyDown={(event) => keyMove(event, item)}
                    >
                      <span>{label(item)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </details>
            <details className="book-tool" data-dock-group="shapes" open>
              <summary data-guide="shapes">
                <Shapes size={17} /> Formas
              </summary>
              <div className="book-shapes">
                {Object.entries(shapes).map(([key, shape]) => (
                  <button
                    className="icon-button"
                    key={key}
                    type="button"
                    title={shape.label}
                    aria-label={shape.label}
                    disabled={full || action.pending}
                    onClick={() =>
                      add({
                        kind: "shape",
                        shape: key as ShapeItem["shape"],
                        color: "#a16e82",
                      })
                    }
                  >
                    <svg
                      viewBox="0 0 100 100"
                      width="22"
                      height="22"
                      aria-hidden="true"
                    >
                      <path
                        d={shape.path}
                        fill={shape.filled ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                ))}
              </div>
            </details>
          </>,
          inspector,
        )}
      {cropping && (
        <CropEditor
          assetId={cropping.asset_id}
          repository={store.repository}
          crop={cropping.crop}
          shape={cropping.shape}
          pending={action.pending}
          onClose={() => setCropId(null)}
          onApply={(cut) => applyCut(cropping, cut)}
        />
      )}
    </section>
  );
}
