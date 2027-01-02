export const BOARD_WIDTH = 1000;
export const BOARD_HEIGHT = 750;
export const PORTRAIT_HEIGHT = (BOARD_WIDTH * 16) / 9;

export type MuralOrientation = "landscape" | "portrait";

export function boardHeight(orientation?: MuralOrientation) {
  return orientation === "portrait" ? PORTRAIT_HEIGHT : BOARD_HEIGHT;
}

export function muralImageSize(orientation: MuralOrientation) {
  return orientation === "portrait"
    ? { width: 1080, height: 1920 }
    : { width: 2000, height: 1500 };
}

/**
 * The format a new page starts with, so that it looks the same on every
 * device: portrait on a phone, landscape on a tablet or computer.
 */
export function newPageFormat(): MuralOrientation {
  const { width, height } = window.screen;
  return Math.min(width, height) < 600 ? "portrait" : "landscape";
}

/** Whether a page made with a layout shows its places in two columns. */
export function twoColumns(
  paper: { orientation?: MuralOrientation; columns?: 2 },
  slots: number,
) {
  return paper.orientation === "portrait" && paper.columns === 2 && slots <= 8
    ? 2
    : undefined;
}
