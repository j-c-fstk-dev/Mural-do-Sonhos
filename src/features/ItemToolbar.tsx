import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Frame,
  Italic,
  Minus,
  Plus,
  Type,
} from "lucide-react";
import type { Card, PhotoFrame } from "../data/model";
import type { CardTextStyle } from "../data/cardText";
import { fonts } from "../data/paper";
import { photoFrameLabels } from "../data/photoFrames";

/** The parts of the library the "Adicionar" buttons open. */
export type LibraryKind = "photos" | "text" | "stickers";
/** The parts of the editor panel where the library shows. */
export type LibrarySlots = {
  photos: HTMLElement | null;
  text: HTMLElement | null;
};

/**
 * The options of the selected item, right next to it on the sheet, like in
 * design apps: what can be done with it is where the eyes already are.
 */
export function ItemToolbar({
  label,
  below = false,
  hint,
  children,
}: {
  label: string;
  below?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the whole bar on the screen, also next to the edges of the sheet.
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    function fit() {
      if (!bar) return;
      bar.style.setProperty("--toolbar-shift", "0px");
      const rect = bar.getBoundingClientRect();
      const area = bar
        .closest(".book-stage, .board-area, main")
        ?.getBoundingClientRect();
      const left = Math.max(6, area?.left ?? 0);
      const right = Math.min(window.innerWidth - 6, area?.right ?? Infinity);
      const shift =
        rect.left < left
          ? left - rect.left
          : rect.right > right
            ? right - rect.right
            : 0;
      bar.style.setProperty("--toolbar-shift", `${Math.round(shift)}px`);
    }
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  });
  return (
    <div
      ref={ref}
      className="item-toolbar"
      data-below={below}
      role="toolbar"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="item-toolbar-buttons">{children}</div>
      {hint && <p className="item-toolbar-hint">{hint}</p>}
    </div>
  );
}

/** "Moldura": a short list of frames, opened from the toolbar. */
export function FrameMenu({
  value,
  fromLayout = false,
  disabled = false,
  onChange,
}: {
  value?: PhotoFrame;
  fromLayout?: boolean;
  disabled?: boolean;
  onChange: (frame?: PhotoFrame) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function close(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const choices: [PhotoFrame | undefined, string][] = [
    ...(fromLayout
      ? [[undefined, "Cartão do modelo"] as [undefined, string]]
      : []),
    ...(Object.entries(photoFrameLabels) as [PhotoFrame, string][]),
  ];
  const current = value ?? (fromLayout ? undefined : "plain");
  return (
    <div
      className="frame-menu"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="item-toolbar-button"
        aria-expanded={open}
        aria-haspopup="true"
        disabled={disabled}
        title={disabled ? "Fotos em forma redonda não têm moldura." : undefined}
        onClick={() => setOpen(!open)}
      >
        <Frame size={16} aria-hidden="true" /> Moldura
      </button>
      {open && (
        <div className="frame-menu-list" role="group" aria-label="Molduras">
          {choices.map(([frame, label]) => (
            <button
              type="button"
              key={label}
              aria-pressed={current === frame}
              data-frame-choice={frame ?? "model"}
              onClick={() => {
                setOpen(false);
                if (current !== frame) onChange(frame);
              }}
            >
              <span className="frame-swatch" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const textColors = [
  "#463c53",
  "#ffffff",
  "#8750b3",
  "#c0496b",
  "#d9773f",
  "#3f7a55",
  "#3b6aa8",
];

/** "Texto": font, size, color and alignment of a phrase card. */
export function TextStyleMenu({
  value,
  disabled = false,
  onChange,
}: {
  value: CardTextStyle;
  disabled?: boolean;
  onChange: (patch: CardTextStyle) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function close(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const scale = value.textScale ?? 100;
  return (
    <div
      className="frame-menu"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="item-toolbar-button"
        aria-expanded={open}
        aria-haspopup="true"
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <Type size={16} aria-hidden="true" /> Letra e cor
      </button>
      {open && (
        <div
          className="frame-menu-list text-style-menu"
          role="group"
          aria-label="Letra e cor do texto"
        >
          <label>
            Letra
            <select
              value={value.font ?? ""}
              onChange={(event) =>
                onChange({
                  font: (event.target.value || undefined) as Card["font"],
                })
              }
            >
              <option value="">Do modelo</option>
              {Object.entries(fonts).map(([key, font]) => (
                <option key={key} value={key}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>
          <div className="text-style-row" role="group" aria-label="Tamanho">
            <button
              type="button"
              aria-label="Diminuir o texto"
              disabled={scale <= 50}
              onClick={() => onChange({ textScale: Math.max(50, scale - 10) })}
            >
              <Minus size={15} aria-hidden="true" />
            </button>
            <span className="text-style-size" aria-live="polite">
              {scale}%
            </span>
            <button
              type="button"
              aria-label="Aumentar o texto"
              disabled={scale >= 250}
              onClick={() => onChange({ textScale: Math.min(250, scale + 10) })}
            >
              <Plus size={15} aria-hidden="true" />
            </button>
          </div>
          <div className="text-style-row" role="group" aria-label="Estilo">
            {(
              [
                ["left", AlignLeft, "Alinhar à esquerda"],
                ["center", AlignCenter, "Centralizar"],
                ["right", AlignRight, "Alinhar à direita"],
              ] as const
            ).map(([align, Icon, label]) => (
              <button
                type="button"
                key={align}
                aria-label={label}
                aria-pressed={(value.align ?? "center") === align}
                onClick={() => onChange({ align })}
              >
                <Icon size={15} aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              aria-label="Negrito"
              aria-pressed={!!value.bold}
              onClick={() => onChange({ bold: value.bold ? undefined : true })}
            >
              <Bold size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Itálico"
              aria-pressed={!!value.italic}
              onClick={() =>
                onChange({ italic: value.italic ? undefined : true })
              }
            >
              <Italic size={15} aria-hidden="true" />
            </button>
          </div>
          <div
            className="text-style-row text-style-colors"
            role="group"
            aria-label="Cor do texto"
          >
            {textColors.map((color) => (
              <button
                type="button"
                key={color}
                aria-label={`Cor ${color}`}
                aria-pressed={(value.textColor ?? "#463c53") === color}
                style={{ background: color }}
                onClick={() =>
                  onChange({
                    textColor: color === "#463c53" ? undefined : color,
                  })
                }
              />
            ))}
            <input
              type="color"
              aria-label="Outra cor do texto"
              value={value.textColor ?? "#463c53"}
              onChange={(event) => onChange({ textColor: event.target.value })}
            />
          </div>
          {(value.font ||
            value.textScale ||
            value.textColor ||
            value.align ||
            value.bold ||
            value.italic) && (
            <button
              type="button"
              className="text-style-reset"
              onClick={() =>
                onChange({
                  font: undefined,
                  textScale: undefined,
                  textColor: undefined,
                  align: undefined,
                  bold: undefined,
                  italic: undefined,
                })
              }
            >
              Voltar ao estilo do modelo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
