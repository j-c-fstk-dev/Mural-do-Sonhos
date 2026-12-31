import { useEffect, useRef, useState, type CSSProperties } from "react";
import { playSound, type SoundName } from "../data/sounds";

/** Confetti and a little sound, when something was conquered. */
export function Celebrate({
  sound,
  pieces = 18,
}: {
  sound: SoundName;
  pieces?: number;
}) {
  useEffect(() => {
    const timer = setTimeout(() => playSound(sound), 60);
    return () => clearTimeout(timer);
  }, [sound]);
  return (
    <div className="garden-confetti" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => (
        <i key={i} style={{ "--i": i } as CSSProperties} />
      ))}
    </div>
  );
}

const seenKey = "mural:garden-shine";

/**
 * Sparkles over the garden when it got care since the last time it was seen:
 * a step, a page of the diary, a watering. `rain` adds the drops.
 */
export function GardenShine({
  points,
  rain = false,
}: {
  points: number;
  rain?: boolean;
}) {
  const place = useRef<HTMLSpanElement>(null);
  const [shine, setShine] = useState(0);
  useEffect(() => {
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(seenKey);
      if (seen === null || Number(seen) > points)
        localStorage.setItem(seenKey, String(points));
    } catch {
      return;
    }
    if (seen === null || Number(seen) >= points) return;
    // On a small phone the watering button is far below the plant: go to it.
    const spot = place.current?.getBoundingClientRect();
    if (rain && spot && (spot.top < 60 || spot.bottom > innerHeight))
      place.current?.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    // Wait until the person can see it: on the screen, with no window open.
    const timer = setInterval(() => {
      const box = place.current?.getBoundingClientRect();
      if (
        !box ||
        box.top > innerHeight * 0.7 ||
        box.bottom < innerHeight * 0.2 ||
        document.querySelector("dialog[open]")
      )
        return;
      clearInterval(timer);
      localStorage.setItem(seenKey, String(points));
      setShine((value) => value + 1);
      playSound(rain ? "water" : "grow");
    }, 250);
    return () => clearInterval(timer);
  }, [points, rain]);
  return (
    <span ref={place} className="garden-shine" aria-hidden="true">
      {shine > 0 && (
        <span key={shine}>
          {rain &&
            Array.from({ length: 12 }, (_, i) => (
              <i
                key={`drop-${i}`}
                className="shine-drop"
                style={{ "--i": i, "--x": (i * 37) % 60 } as CSSProperties}
              />
            ))}
          {Array.from({ length: 10 }, (_, i) => (
            <svg
              key={i}
              viewBox="0 0 24 24"
              className="shine-star"
              style={
                {
                  "--i": i + (rain ? 7 : 0),
                  "--x": (i * 41) % 76,
                  "--y": (i * 29) % 62,
                } as CSSProperties
              }
            >
              <path d="M12 0c1.4 7.6 3.4 10.3 12 12-8.6 1.7-10.6 4.4-12 12-1.4-7.6-3.4-10.3-12-12 8.6-1.7 10.6-4.4 12-12Z" />
            </svg>
          ))}
        </span>
      )}
    </span>
  );
}
