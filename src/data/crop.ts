import { useEffect, useState } from "react";
import type { Asset } from "./model";
import type { Repository } from "./repository";

/** The part of a photo that shows, in fractions (0 to 1) of the photo. */
export type Crop = { x: number; y: number; w: number; h: number };
export type CropShape = "rect" | "circle" | "ellipse" | "heart" | "star";

/** Paths in a 100 × 100 box, stretched to the size of the cut. */
export const cropShapePaths: Record<
  Exclude<CropShape, "rect" | "circle" | "ellipse">,
  string
> = {
  heart:
    "M50 96C41 89 1 62 1 30 1 5 32 -1 50 22 68 -1 99 5 99 30 99 62 59 89 50 96Z",
  star: "M50 1 64.5 33.5 99 37.5 73 61.5 80.5 98 50 80 19.5 98 27 61.5 1 37.5 35.5 33.5Z",
};

/**
 * Formats offered when cutting a photo. ratio: width / height of the cut;
 * null keeps the photo's own; "free" lets the person drag the frame.
 */
export const cropFormats = [
  { id: "original", label: "Original", ratio: null, shape: "rect" },
  { id: "free", label: "Livre", ratio: "free", shape: "rect" },
  { id: "square", label: "Quadrado", ratio: 1, shape: "rect" },
  { id: "4:3", label: "4:3", ratio: 4 / 3, shape: "rect" },
  { id: "3:4", label: "3:4", ratio: 3 / 4, shape: "rect" },
  { id: "16:9", label: "16:9", ratio: 16 / 9, shape: "rect" },
  { id: "9:16", label: "9:16", ratio: 9 / 16, shape: "rect" },
  { id: "circle", label: "Círculo", ratio: 1, shape: "circle" },
  { id: "ellipse", label: "Elipse", ratio: "free", shape: "ellipse" },
  { id: "heart", label: "Coração", ratio: 1, shape: "heart" },
  { id: "star", label: "Estrela", ratio: 1, shape: "star" },
] as const satisfies readonly {
  id: string;
  label: string;
  ratio: number | null | "free";
  shape: CropShape;
}[];
export type CropFormat = (typeof cropFormats)[number];

export const isCut = (crop?: Crop, shape?: CropShape) =>
  !!crop || (!!shape && shape !== "rect");

/** width / height of what shows of the photo. */
export function cutRatio(size: { width: number; height: number }, crop?: Crop) {
  return (
    (size.width * (crop?.w ?? 1)) / Math.max(1, size.height * (crop?.h ?? 1))
  );
}

/** Traces the shape over a box of the given size, ready to clip or fill. */
export function shapePath(
  ctx: CanvasRenderingContext2D,
  shape: CropShape,
  width: number,
  height: number,
) {
  ctx.beginPath();
  if (shape === "rect") ctx.rect(0, 0, width, height);
  else if (shape === "circle" || shape === "ellipse")
    ctx.ellipse(
      width / 2,
      height / 2,
      width / 2,
      height / 2,
      0,
      0,
      Math.PI * 2,
    );
  else {
    const path = new Path2D();
    path.addPath(
      new Path2D(cropShapePaths[shape]),
      new DOMMatrix().scale(width / 100, height / 100),
    );
    return path;
  }
  return null;
}

/** CSS that clips an element to the shape, for the cut preview. */
export function shapeStyle(shape: CropShape) {
  if (shape === "circle" || shape === "ellipse")
    return { clipPath: "ellipse(50% 50% at 50% 50%)" };
  if (shape === "rect") return {};
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${cropShapePaths[shape]}"/></svg>`;
  const mask = `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / 100% 100% no-repeat`;
  return { mask, WebkitMask: mask };
}

const MAX_SIDE = 2400;

/**
 * Draws only the cut part of the photo, with transparent corners outside
 * round shapes. The original file stays as it is: cutting again starts
 * from the whole photo.
 */
export async function cutImage(
  blob: Blob,
  crop?: Crop,
  shape: CropShape = "rect",
) {
  const image = await createImageBitmap(blob);
  try {
    const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
    const sx = c.x * image.width;
    const sy = c.y * image.height;
    const sw = Math.max(1, c.w * image.width);
    const sh = Math.max(1, c.h * image.height);
    const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext("2d")!;
    const path = shapePath(ctx, shape, canvas.width, canvas.height);
    if (path) ctx.clip(path);
    else ctx.clip();
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    image.close();
  }
}

/** The photo as it should be drawn: whole, or only its cut part. */
export async function photoSource(
  asset: Asset,
  crop?: Crop,
  shape?: CropShape,
): Promise<{
  image: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}> {
  if (isCut(crop, shape)) {
    const canvas = await cutImage(asset.blob, crop, shape);
    return {
      image: canvas,
      width: canvas.width,
      height: canvas.height,
      close() {},
    };
  }
  const bitmap = await createImageBitmap(asset.blob);
  return {
    image: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
  };
}

/** A URL of the photo as it shows: whole, or only its cut part. */
export function usePhotoUrl(
  assetId: string | null,
  repository: Repository,
  crop?: Crop,
  shape?: CropShape,
) {
  const key = `${assetId}|${JSON.stringify(crop ?? null)}|${shape ?? "rect"}`;
  const [state, setState] = useState<{
    key: string;
    url: string;
    missing: boolean;
  } | null>(null);
  useEffect(() => {
    if (!assetId) return;
    let live = true;
    let url = "";
    void (async () => {
      try {
        const asset = await repository.asset(assetId);
        if (!asset) throw new Error("missing");
        let blob = asset.blob;
        if (isCut(crop, shape)) {
          const canvas = await cutImage(asset.blob, crop, shape);
          blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
              (value) => (value ? resolve(value) : reject(new Error("cut"))),
              shape && shape !== "rect" ? "image/png" : "image/jpeg",
              0.92,
            ),
          );
        }
        if (!live) return;
        url = URL.createObjectURL(blob);
        setState({ key, url, missing: false });
      } catch {
        if (live) setState({ key, url: "", missing: true });
      }
    })();
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
    // The key covers the crop and the shape.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, repository]);
  return state?.key === key ? state : { url: "", missing: false };
}

/**
 * Where a photo that fills its card is held at first, in percent from the
 * top: a little above the middle, where faces usually are.
 */
export const FILL_FOCUS_Y = 30;
