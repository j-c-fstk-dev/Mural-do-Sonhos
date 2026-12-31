import { Check, Flag, Star } from "lucide-react";
import type { CSSProperties } from "react";

/** The dot of a step on the path: done, the one of now, or still ahead. */
export function TrailDot({
  state,
  number,
}: {
  state: "done" | "now" | "ahead";
  number?: number;
}) {
  return (
    <span
      className="trail-dot"
      data-state={state}
      aria-hidden="true"
      style={{ "--turn": (number ?? 1) % 4 } as CSSProperties}
    >
      {state === "done" ? (
        <Check size={25} strokeWidth={3.6} />
      ) : state === "now" ? (
        <i />
      ) : (
        number
      )}
    </span>
  );
}

/** The end of a stage. */
export function TrailFlag({ state }: { state: "done" | "now" | "ahead" }) {
  return (
    <span className="trail-flag" data-state={state} aria-hidden="true">
      {state === "done" ? (
        <Check size={38} strokeWidth={3.4} />
      ) : (
        <Flag size={34} strokeWidth={2.6} />
      )}
    </span>
  );
}

/** The dream at the end of the path: a light that breathes. */
export function DreamLight({ achieved = false }: { achieved?: boolean }) {
  return (
    <span
      className="dream-light"
      data-achieved={achieved || undefined}
      aria-hidden="true"
    >
      <i />
      <i />
      <span>
        <Star size={46} fill="currentColor" strokeLinejoin="round" />
      </span>
    </span>
  );
}
