import type { PhotoFrame } from "./model";

const frameColors = {
  polaroid: "#fffdf8",
  album: "#fff",
  kraft: "#c7a476",
  film: "#302c32",
};

export function photoFrameColor(frame?: PhotoFrame) {
  return frame && frame !== "plain" ? frameColors[frame] : undefined;
}

/** The names people see, in the order they are offered. */
export const photoFrameLabels: Record<PhotoFrame, string> = {
  plain: "Sem moldura",
  polaroid: "Polaroide",
  album: "Borda branca fina",
  kraft: "Papel kraft",
  film: "Filme fotográfico",
};

/**
 * The border around the photo, as a share of the framed item's width (left
 * and right) and height (top and bottom). The photo is never cut by it.
 */
export function photoFrameInsets(frame?: PhotoFrame) {
  switch (frame) {
    case "polaroid":
      return { side: 0.065, top: 0.06, bottom: 0.185 };
    case "album":
      return { side: 0.03, top: 0.03, bottom: 0.03 };
    case "kraft":
      return { side: 0.065, top: 0.06, bottom: 0.06 };
    case "film":
      return { side: 0.04, top: 0.12, bottom: 0.12 };
    default:
      return { side: 0, top: 0, bottom: 0 };
  }
}

/** The film's little holes, along the top and bottom bands. */
export function drawFilmHoles(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  band: number,
) {
  const size = Math.max(2, band * 0.4);
  const step = size * 2.2;
  ctx.save();
  ctx.fillStyle = "#f3efe8";
  for (let left = x + step / 2; left + size < x + width; left += step) {
    ctx.fillRect(left, y + (band - size) / 2, size, size);
    ctx.fillRect(left, y + height - band + (band - size) / 2, size, size);
  }
  ctx.restore();
}
