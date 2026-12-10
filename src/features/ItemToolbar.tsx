import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Frame } from "lucide-react";
import type { PhotoFrame } from "../data/model";
import { photoFrameLabels } from "../data/photoFrames";

/** The parts of the library the "Adicionar" buttons open. */
export type LibraryKind = "photos" | "text" | "stickers";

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
