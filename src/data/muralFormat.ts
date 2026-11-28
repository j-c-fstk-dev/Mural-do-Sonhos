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
