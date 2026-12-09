import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Minus, Plus } from "lucide-react";
import { Modal } from "../components/ui";
import {
  cropFormats,
  cropShapePaths,
  cutRatio,
  type Crop,
  type CropFormat,
  type CropShape,
} from "../data/crop";
import type { Repository } from "../data/repository";
import { useAssetImage } from "../data/useAssetImage";

/** Where the frame looks at: its center, in fractions of the photo. */
type View = { cx: number; cy: number; zoom: number };
const MAX_ZOOM = 6;
const MARGIN = 22;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

/** What the frame shows, for a frame ratio r over a photo of ratio R. */
function visible(r: number, R: number, zoom: number) {
  return r >= R
    ? { w: 1 / zoom, h: R / r / zoom }
    : { w: r / R / zoom, h: 1 / zoom };
}

function clampView(view: View, r: number, R: number): View {
  const zoom = clamp(view.zoom, 1, MAX_ZOOM);
  const { w, h } = visible(r, R, zoom);
  return {
    zoom,
    cx: clamp(view.cx, w / 2, 1 - w / 2),
    cy: clamp(view.cy, h / 2, 1 - h / 2),
  };
}

function initialFormat(R: number, crop?: Crop, shape?: CropShape) {
  const ratio = cutRatio({ width: R, height: 1 }, crop);
  const near = (value: number) => Math.abs(value - ratio) < 0.02;
  if (!crop && (!shape || shape === "rect"))
    return { format: cropFormats[0] as CropFormat, free: R };
  const format =
    cropFormats.find(
      (item) =>
        item.shape === (shape ?? "rect") &&
        (item.ratio === "free" ||
          (item.ratio === null ? near(R) : near(item.ratio))),
    ) ?? cropFormats[1];
  return { format: format as CropFormat, free: ratio };
}

export function CropEditor({
  assetId,
  repository,
  crop,
  shape,
  onApply,
  onClose,
  pending,
  note,
}: {
  assetId: string;
  repository: Repository;
  crop?: Crop;
  shape?: CropShape;
  onApply: (cut: { crop?: Crop; shape?: CropShape }) => void;
  onClose: () => void;
  pending?: boolean;
  note?: string;
}) {
  const { url, missing } = useAssetImage(assetId, repository);
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  return (
    <Modal title="Recortar foto" onClose={onClose}>
      <div className="crop-editor">
        {missing ? (
          <p role="alert">Não foi possível abrir esta foto.</p>
        ) : !url || !size ? (
          <>
            <p className="crop-loading">Abrindo a foto…</p>
            {url && (
              <img
                src={url}
                alt=""
                hidden
                onLoad={(event) =>
                  setSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  })
                }
              />
            )}
          </>
        ) : (
          <CropStage
            url={url}
            size={size}
            crop={crop}
            shape={shape}
            onApply={onApply}
            onClose={onClose}
            pending={pending}
            note={note}
          />
        )}
      </div>
    </Modal>
  );
}

function CropStage({
  url,
  size,
  crop,
  shape,
  onApply,
  onClose,
  pending,
  note,
}: {
  url: string;
  size: { width: number; height: number };
  crop?: Crop;
  shape?: CropShape;
  onApply: (cut: { crop?: Crop; shape?: CropShape }) => void;
  onClose: () => void;
  pending?: boolean;
  note?: string;
}) {
  const R = size.width / size.height;
  const [start] = useState(() => initialFormat(R, crop, shape));
  const [format, setFormat] = useState<CropFormat>(start.format);
  const [freeRatio, setFreeRatio] = useState(start.free);
  const ratio =
    format.ratio === null
      ? R
      : format.ratio === "free"
        ? freeRatio
        : format.ratio;
  const [view, setView] = useState<View>(() =>
    crop
      ? clampView(
          {
            cx: crop.x + crop.w / 2,
            cy: crop.y + crop.h / 2,
            zoom: 1 / Math.max(crop.w, crop.h),
          },
          start.format.ratio === null
            ? R
            : start.format.ratio === "free"
              ? start.free
              : start.format.ratio,
          R,
        )
      : { cx: 0.5, cy: 0.5, zoom: 1 },
  );
  const shown = clampView(view, ratio, R);
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 320, height: 320 });
  useEffect(() => {
    const element = stage.current!;
    const observer = new ResizeObserver(() =>
      setBox({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const room = {
    width: Math.max(40, box.width - MARGIN * 2),
    height: Math.max(40, box.height - MARGIN * 2),
  };
  const frame =
    room.width / room.height > ratio
      ? { width: room.height * ratio, height: room.height }
      : { width: room.width, height: room.width / ratio };
  const left = (box.width - frame.width) / 2;
  const top = (box.height - frame.height) / 2;
  const part = visible(ratio, R, shown.zoom);
  const imageWidth = frame.width / part.w;
  const imageHeight = frame.height / part.h;
  const imageLeft = left + frame.width / 2 - shown.cx * imageWidth;
  const imageTop = top + frame.height / 2 - shown.cy * imageHeight;

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const resizing = useRef<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  function pan(dx: number, dy: number) {
    setView(
      clampView(
        {
          ...shown,
          cx: shown.cx - dx / imageWidth,
          cy: shown.cy - dy / imageHeight,
        },
        ratio,
        R,
      ),
    );
  }
  function zoomBy(factor: number) {
    setView(clampView({ ...shown, zoom: shown.zoom * factor }, ratio, R));
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }
  function moveTo(event: PointerEvent<HTMLDivElement>) {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const next = { x: event.clientX, y: event.clientY };
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.entries()];
      const other = a[0] === event.pointerId ? b[1] : a[1];
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      if (before > 0) zoomBy(after / before);
    } else pan(next.x - last.x, next.y - last.y);
    pointers.current.set(event.pointerId, next);
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[event.key]) pan(...moves[event.key]);
    else if (event.key === "+" || event.key === "=") zoomBy(1.15);
    else if (event.key === "-") zoomBy(1 / 1.15);
    else return;
    event.preventDefault();
  }

  function resizeDown(event: PointerEvent<HTMLButtonElement>) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizing.current = {
      x: event.clientX,
      y: event.clientY,
      w: frame.width,
      h: frame.height,
    };
  }
  function resizeMove(event: PointerEvent<HTMLButtonElement>) {
    const current = resizing.current;
    if (!current) return;
    event.stopPropagation();
    const w = clamp(
      current.w + (event.clientX - current.x) * 2,
      40,
      room.width,
    );
    const h = clamp(
      current.h + (event.clientY - current.y) * 2,
      40,
      room.height,
    );
    setFreeRatio(clamp(w / h, 0.2, 5));
  }
  function resizeKey(event: KeyboardEvent<HTMLButtonElement>) {
    const factor = {
      ArrowRight: 1.05,
      ArrowLeft: 1 / 1.05,
      ArrowUp: 1.05,
      ArrowDown: 1 / 1.05,
    }[event.key];
    if (!factor) return;
    event.preventDefault();
    event.stopPropagation();
    setFreeRatio((value) =>
      clamp(
        event.key === "ArrowUp" || event.key === "ArrowDown"
          ? value / factor
          : value * factor,
        0.2,
        5,
      ),
    );
  }

  function apply() {
    const { w, h } = visible(ratio, R, shown.zoom);
    const next = {
      x: clamp(shown.cx - w / 2, 0, 1 - w),
      y: clamp(shown.cy - h / 2, 0, 1 - h),
      w: Math.min(1, w),
      h: Math.min(1, h),
    };
    const whole = next.w > 0.999 && next.h > 0.999;
    onApply({
      crop: whole ? undefined : next,
      shape: format.shape === "rect" ? undefined : format.shape,
    });
  }

  const outline =
    format.shape === "rect" ? (
      <rect x={left} y={top} width={frame.width} height={frame.height} />
    ) : format.shape === "circle" || format.shape === "ellipse" ? (
      <ellipse
        cx={left + frame.width / 2}
        cy={top + frame.height / 2}
        rx={frame.width / 2}
        ry={frame.height / 2}
      />
    ) : (
      <path
        d={cropShapePaths[format.shape]}
        transform={`translate(${left} ${top}) scale(${frame.width / 100} ${frame.height / 100})`}
      />
    );

  return (
    <>
      <div
        className="crop-formats"
        role="radiogroup"
        aria-label="Formato do recorte"
      >
        {cropFormats.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            className="chip"
            aria-checked={format.id === item.id}
            onClick={() => {
              if (item.ratio === "free" && format.ratio !== "free")
                setFreeRatio(ratio);
              setFormat(item);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        ref={stage}
        className="crop-stage"
        tabIndex={0}
        role="group"
        aria-label="Enquadrar a foto. Arraste ou use as setas para mover. Use + e − para aproximar."
        onPointerDown={down}
        onPointerMove={moveTo}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(event) => zoomBy(Math.exp(-event.deltaY * 0.0015))}
        onKeyDown={key}
      >
        <img
          src={url}
          alt=""
          draggable={false}
          style={{
            left: imageLeft,
            top: imageTop,
            width: imageWidth,
            height: imageHeight,
          }}
        />
        <svg
          className="crop-overlay"
          width={box.width}
          height={box.height}
          aria-hidden="true"
        >
          <defs>
            <mask id="crop-hole">
              <rect width={box.width} height={box.height} fill="white" />
              <g fill="black">{outline}</g>
            </mask>
          </defs>
          <rect
            width={box.width}
            height={box.height}
            className="crop-shade"
            mask="url(#crop-hole)"
          />
          <g className="crop-outline">{outline}</g>
        </svg>
        {format.ratio === "free" && (
          <button
            type="button"
            className="crop-resize"
            aria-label="Mudar a forma do recorte. Use as setas."
            style={{ left: left + frame.width, top: top + frame.height }}
            onPointerDown={resizeDown}
            onPointerMove={resizeMove}
            onPointerUp={() => (resizing.current = null)}
            onPointerCancel={() => (resizing.current = null)}
            onKeyDown={resizeKey}
          />
        )}
      </div>
      <div className="crop-zoom">
        <button
          type="button"
          className="icon-button"
          aria-label="Afastar"
          onClick={() => zoomBy(1 / 1.2)}
        >
          <Minus size={18} />
        </button>
        <label>
          <span className="sr-only">Aproximar</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={shown.zoom}
            onChange={(event) =>
              setView(
                clampView(
                  { ...shown, zoom: event.currentTarget.valueAsNumber },
                  ratio,
                  R,
                ),
              )
            }
          />
        </label>
        <button
          type="button"
          className="icon-button"
          aria-label="Aproximar mais"
          onClick={() => zoomBy(1.2)}
        >
          <Plus size={18} />
        </button>
      </div>
      <p className="crop-help">
        Arraste a foto para enquadrar. Use dois dedos ou a barra para aproximar.
        {format.ratio === "free" && " Puxe o canto para mudar a forma."}
        {note && ` ${note}`}
      </p>
      <div className="crop-actions">
        <button type="button" className="secondary" onClick={onClose}>
          Cancelar
        </button>
        {(crop || (shape && shape !== "rect")) && (
          <button
            type="button"
            className="secondary"
            disabled={pending}
            onClick={() => onApply({})}
          >
            Tirar recorte
          </button>
        )}
        <button type="button" disabled={pending} onClick={apply}>
          Aplicar recorte
        </button>
      </div>
    </>
  );
}
