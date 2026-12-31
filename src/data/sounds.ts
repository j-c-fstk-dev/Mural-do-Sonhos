// Small sounds made on the spot, with no files to download. They only play
// after a tap, and the person can turn them off in Cópias e ajustes.
const key = "mural:sounds";

export type SoundName = "step" | "stage" | "dream" | "seal" | "water" | "grow";

export function soundsOn() {
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

export function setSounds(on: boolean) {
  try {
    if (on) localStorage.removeItem(key);
    else localStorage.setItem(key, "off");
  } catch {
    // Without storage the choice lasts until the page is reloaded.
  }
}

let context: AudioContext | undefined;
let freeAt = 0;

/** Phones only let sound start inside a tap: get ready on each one. */
function wake() {
  if (!soundsOn()) return;
  try {
    if (!context) {
      // Mix with the person's music, and stay quiet in silent mode.
      const session = (
        navigator as Navigator & { audioSession?: { type: string } }
      ).audioSession;
      if (session) session.type = "ambient";
      context = new AudioContext();
    }
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch {
    context = undefined;
  }
}

export function listenForTaps() {
  document.addEventListener("click", wake, true);
  return () => document.removeEventListener("click", wake, true);
}

/** Each note: when it starts, its pitch, how long it rings, how loud. */
type Note = [start: number, pitch: number, length: number, volume: number];
const melodies: Record<SoundName, Note[]> = {
  step: [
    [0, 659, 0.25, 0.1],
    [0.1, 988, 0.5, 0.1],
  ],
  stage: [
    [0, 523, 0.3, 0.09],
    [0.12, 659, 0.3, 0.09],
    [0.24, 784, 0.3, 0.09],
    [0.38, 1047, 0.9, 0.1],
  ],
  dream: [
    [0, 523, 0.35, 0.08],
    [0.14, 659, 0.35, 0.08],
    [0.28, 784, 0.35, 0.08],
    [0.42, 1047, 0.5, 0.09],
    [0.7, 880, 0.35, 0.07],
    [0.86, 1047, 1.6, 0.08],
    [0.86, 1319, 1.6, 0.06],
    [0.86, 784, 1.6, 0.06],
  ],
  seal: [
    [0, 392, 0.9, 0.08],
    [0.08, 523, 0.9, 0.07],
    [0.16, 659, 1.1, 0.07],
  ],
  water: [
    [0, 780, 0.12, 0.07],
    [0.13, 990, 0.12, 0.06],
    [0.24, 700, 0.12, 0.07],
    [0.38, 1080, 0.12, 0.05],
    [0.5, 860, 0.14, 0.06],
  ],
  grow: [
    [0, 1319, 0.35, 0.04],
    [0.09, 1568, 0.35, 0.04],
    [0.18, 2093, 0.6, 0.035],
  ],
};

export function playSound(name: SoundName) {
  if (!soundsOn()) return;
  if (name !== "grow") navigator.vibrate?.(name === "dream" ? 40 : 15);
  if (!context || context.state === "closed") return;
  // Two conquests at once (a step and what it gave to the garden) sound one
  // after the other.
  const now = Math.max(context.currentTime + 0.03, freeAt);
  freeAt = now + Math.max(...melodies[name].map(([start]) => start)) + 0.35;
  for (const [start, pitch, length, volume] of melodies[name]) {
    const note = context.createOscillator();
    const level = context.createGain();
    note.type = name === "water" ? "sine" : "triangle";
    note.frequency.setValueAtTime(pitch, now + start);
    // A drop slides up as it falls in the water.
    if (name === "water")
      note.frequency.exponentialRampToValueAtTime(
        pitch * 1.7,
        now + start + length,
      );
    level.gain.setValueAtTime(0.0001, now + start);
    level.gain.exponentialRampToValueAtTime(volume, now + start + 0.015);
    level.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
    note.connect(level).connect(context.destination);
    note.start(now + start);
    note.stop(now + start + length + 0.05);
  }
}
