import { Check, Flag, Star } from "lucide-react";
import type { CSSProperties } from "react";

/** The dot of a step on the path: done, the one of now, or still ahead. */
export function TrailDot({
  state,
  number,
  part,
}: {
  state: "done" | "now" | "ahead";
  number?: number;
  /** How much of a step of several days is done, from 0 to 1. */
  part?: number;
}) {
  return (
    <span
      className="trail-dot"
      data-state={state}
      aria-hidden="true"
      style={{ "--turn": (number ?? 1) % 4 } as CSSProperties}
    >
      {part !== undefined && <DayRing part={part} />}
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

/** A circle that fills up as the days of a step are marked. */
export function DayRing({ part }: { part: number }) {
  return (
    <svg className="day-ring" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" />
      <circle
        cx="50"
        cy="50"
        r="45"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - part}
        // The round tip would show as a dot at zero.
        opacity={part > 0 ? 1 : 0}
        transform="rotate(-90 50 50)"
      />
    </svg>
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
