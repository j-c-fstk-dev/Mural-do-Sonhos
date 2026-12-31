import { createRoot } from "react-dom/client";
import { download } from "../data/download";
import { drawShape, drawText, itemHeight } from "../data/freeBoard";
import type { FreeItem, Workspace } from "../data/model";
import { muralImageSize } from "../data/muralFormat";
import { drawPageBackground, fonts } from "../data/paper";
import type { Repository } from "../data/repository";
import { sheetWidth } from "../data/sheetWidth";
import { SheetPage } from "./MuralSheet";
import { usedHeight } from "./usedHeight";

/*
 * The picture of a page made with a layout. The very sheet of the editor is
 * laid out off the screen, and what the browser placed is painted: so the
 * picture always looks like the page, on the device where it was made.
 */

const WIDTH = 1440;
/** Phones refuse canvases that are too big: long pages come out smaller. */
const MAX_AREA = 10_000_000;
const INK = "#49374126";

type Box = { x: number; y: number; w: number; h: number };

export async function exportMural(data: Workspace, repository: Repository) {
  download(await renderMural(data, repository), "meu-mural-dos-sonhos.png");
}

export async function renderMural(data: Workspace, repository: Repository) {
  for (const { asset_id } of data.cards)
    if (asset_id && !(await repository.asset(asset_id)))
      throw new Error("Imagem não encontrada. Revise o mural.");
  await Promise.allSettled(
    [...data.free_items, ...data.cards].flatMap((item) =>
      "font" in item && item.font
        ? [400, 700].map((weight) =>
            document.fonts.load(
              `${weight} 20px ${fonts[item.font!].family}`,
              item.body,
            ),
          )
        : [],
    ),
  );
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.className = "mural-sheet-offscreen";
  host.style.width = `${sheetWidth(Math.min(1000, window.innerWidth))}px`;
  document.body.append(host);
  const root = createRoot(host);
  try {
    root.render(<SheetPage data={data} repository={repository} />);
    const sheet = await ready(host);
    return await paint(sheet, data, repository);
  } finally {
    root.unmount();
    host.remove();
  }
}

/** Waits until every photo and sticker of the sheet is there. */
async function ready(host: HTMLElement) {
  const limit = Date.now() + 20_000;
  while (Date.now() < limit) {
    const sheet = host.querySelector<HTMLElement>(".template-paper");
    const images = [...host.querySelectorAll("img")];
    if (
      sheet &&
      !host.querySelector(".image-placeholder") &&
      images.every((image) => image.complete)
    ) {
      await Promise.allSettled(images.map((image) => image.decode()));
      await document.fonts.ready;
      return sheet;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Falha ao exportar o mural.");
}

async function paint(
  sheet: HTMLElement,
  data: Workspace,
  repository: Repository,
) {
  const shown = usedHeight(sheet);
  // Without the turns, every box measured is the element's own; the turns are
  // painted later, around each one's center.
  const turns = new Map<Element, DOMMatrix>();
  for (const element of sheet.querySelectorAll<HTMLElement>(
    ".mural-card, .tape, .book-element",
  )) {
    const { transform } = getComputedStyle(element);
    if (transform !== "none") turns.set(element, new DOMMatrix(transform));
  }
  for (const element of turns.keys())
    (element as HTMLElement).style.transform = "none";

  const origin = sheet.getBoundingClientRect();
  const orientation = data.paper.orientation;
  const fixed = orientation && muralImageSize(orientation);
  const scale = Math.min(
    WIDTH / origin.width,
    Math.sqrt(MAX_AREA / (origin.width * shown)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = fixed ? fixed.width : Math.round(origin.width * scale);
  canvas.height = fixed ? fixed.height : Math.round(shown * scale);
  const ctx = canvas.getContext("2d")!;
  const zoom = canvas.width / origin.width;
  ctx.scale(zoom, canvas.height / shown);
  ctx.imageSmoothingQuality = "high";

  if (data.paper.patternId || data.paper.brandPaper)
    await drawPageBackground(
      ctx,
      data.paper,
      origin.width,
      origin.height,
      repository,
    );
  else {
    ctx.fillStyle = data.paper.background;
    ctx.fillRect(0, 0, origin.width, origin.height);
    drawTexture(ctx, data.paper.texture, origin.width, origin.height);
  }

  const items = new Map(data.free_items.map((item) => [item.id, item]));
  const boxOf = (rect: DOMRect): Box => ({
    x: rect.left - origin.left,
    y: rect.top - origin.top,
    w: rect.width,
    h: rect.height,
  });

  function draw(element: HTMLElement) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") return;
    const box = boxOf(element.getBoundingClientRect());
    ctx.save();
    const turn = turns.get(element);
    if (turn) {
      const x = box.x + box.w / 2;
      const y = box.y + box.h / 2;
      ctx.translate(x, y);
      ctx.transform(turn.a, turn.b, turn.c, turn.d, turn.e, turn.f);
      ctx.translate(-x, -y);
    }
    drawBox(ctx, box, style, zoom);
    if (
      element.matches(".card-photo") &&
      element.closest('[data-frame="film"]')
    )
      drawHoles(ctx, box);
    if (style.overflowX !== "visible") {
      trace(ctx, box, parseFloat(style.borderTopLeftRadius) || 0);
      ctx.clip();
    }
    if (element instanceof HTMLImageElement)
      drawImage(ctx, element, box, style);
    else if (element instanceof HTMLCanvasElement) {
      const id = element.closest<HTMLElement>("[data-item]")?.dataset.item;
      const item = id ? items.get(id) : undefined;
      if (item) drawItem(ctx, item, box);
    } else {
      for (const child of element.childNodes)
        if (child instanceof Text) drawLines(ctx, child, style, boxOf);
      const children = [...element.children] as HTMLElement[];
      // The tape goes over the photo, though it comes first.
      for (const child of [
        ...children.filter((child) => !child.matches(".tape")),
        ...children.filter((child) => child.matches(".tape")),
      ])
        draw(child);
    }
    ctx.restore();
  }
  for (const child of sheet.children) draw(child as HTMLElement);

  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Falha ao exportar o mural.")),
      "image/png",
    ),
  );
}

function trace(ctx: CanvasRenderingContext2D, box: Box, radius: number) {
  ctx.beginPath();
  if (radius)
    ctx.roundRect(
      box.x,
      box.y,
      box.w,
      box.h,
      Math.min(radius, box.w / 2, box.h / 2),
    );
  else ctx.rect(box.x, box.y, box.w, box.h);
}

/** The background of an element, with its shadow and its inner line. */
function drawBox(
  ctx: CanvasRenderingContext2D,
  box: Box,
  style: CSSStyleDeclaration,
  zoom: number,
) {
  const color = style.backgroundColor;
  if (color === "transparent" || /,\s*0\)$/.test(color)) return;
  // "rgba(…) 2px 4px 9px 0px, rgb(…) 0px 0px 0px 1px inset"
  const shadows = [
    ...style.boxShadow.matchAll(
      /(rgba?\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px (-?[\d.]+)px( inset)?/g,
    ),
  ];
  trace(ctx, box, parseFloat(style.borderTopLeftRadius) || 0);
  ctx.save();
  const outer = shadows.find((shadow) => !shadow[6]);
  if (outer) {
    // The canvas does not scale shadows with the drawing.
    ctx.shadowColor = outer[1];
    ctx.shadowOffsetX = Number(outer[2]) * zoom;
    ctx.shadowOffsetY = Number(outer[3]) * zoom;
    ctx.shadowBlur = Number(outer[4]) * zoom;
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  const inner = shadows.find((shadow) => shadow[6]);
  if (inner) {
    const line = Number(inner[5]);
    ctx.strokeStyle = inner[1];
    ctx.lineWidth = line;
    ctx.strokeRect(
      box.x + line / 2,
      box.y + line / 2,
      box.w - line,
      box.h - line,
    );
  }
}

/** The film's little holes, as the styles draw them. */
function drawHoles(ctx: CanvasRenderingContext2D, box: Box) {
  ctx.fillStyle = "#f3efe8";
  for (let x = 3 - 11; x < box.w; x += 11) {
    const left = Math.max(0, x);
    const width = Math.min(box.w, x + 4.95) - left;
    if (width <= 0) continue;
    for (const y of [6, box.h - 11])
      ctx.fillRect(box.x + left, box.y + y, width, 5);
  }
}

function drawImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  box: Box,
  style: CSSStyleDeclaration,
) {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height || !box.w || !box.h) return;
  const fits = [box.w / width, box.h / height];
  const [x, y] = style.objectPosition
    .split(" ")
    .map((value) => parseFloat(value) / 100);
  let w = box.w;
  let h = box.h;
  if (style.objectFit === "cover" || style.objectFit === "contain") {
    const scale = (style.objectFit === "cover" ? Math.max : Math.min)(...fits);
    w = width * scale;
    h = height * scale;
  }
  ctx.save();
  trace(ctx, box, parseFloat(style.borderTopLeftRadius) || 0);
  ctx.clip();
  ctx.drawImage(image, box.x + (box.w - w) * x, box.y + (box.h - h) * y, w, h);
  ctx.restore();
}

/** A text or a shape of the sheet, painted again to be sharp at this size. */
function drawItem(ctx: CanvasRenderingContext2D, item: FreeItem, box: Box) {
  const height = itemHeight(item);
  const scale = Math.min(box.w / item.width, box.h / height);
  ctx.save();
  ctx.translate(
    box.x + (box.w - item.width * scale) / 2,
    box.y + (box.h - height * scale) / 2,
  );
  ctx.scale(scale, scale);
  if (item.kind === "text") drawText(ctx, item);
  if (item.kind === "shape") drawShape(ctx, item);
  ctx.restore();
}

/** Writes a text with its lines broken where the browser broke them. */
function drawLines(
  ctx: CanvasRenderingContext2D,
  node: Text,
  style: CSSStyleDeclaration,
  boxOf: (rect: DOMRect) => Box,
) {
  const lines: { text: string; box: Box; right: number }[] = [];
  const range = document.createRange();
  let index = 0;
  for (const char of node.data) {
    range.setStart(node, index);
    range.setEnd(node, (index += char.length));
    const rect = range.getClientRects()[0];
    if (!rect || (!rect.width && !lines.length)) continue;
    const box = boxOf(rect);
    const line = lines.at(-1);
    if (line && Math.abs(line.box.y - box.y) < box.h / 2) {
      line.text += char;
      line.right = Math.max(line.right, box.x + box.w);
    } else if (char.trim())
      lines.push({ text: char, box, right: box.x + box.w });
  }
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.fillStyle = style.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const size = parseFloat(style.fontSize);
  for (const { text, box, right } of lines) {
    const shown = text.trimEnd();
    const metrics = ctx.measureText(shown);
    const content =
      metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
    const y = box.y + (box.h - content) / 2 + metrics.fontBoundingBoxAscent;
    ctx.fillText(shown, box.x, y);
    if (style.textDecorationLine.includes("underline"))
      ctx.fillRect(
        box.x,
        y + (parseFloat(style.textUnderlineOffset) || size * 0.12),
        Math.min(metrics.width, right - box.x),
        Math.max(0.7, size / 16),
      );
  }
}

/** The paper's drawing, in the same measures as the styles. */
function drawTexture(
  ctx: CanvasRenderingContext2D,
  texture: Workspace["paper"]["texture"],
  width: number,
  height: number,
) {
  ctx.fillStyle = INK;
  if (texture === "dots") {
    ctx.beginPath();
    for (let y = 9; y < height + 2; y += 18)
      for (let x = 9; x < width + 2; x += 18) {
        ctx.moveTo(x + 1.15, y);
        ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      }
    ctx.fill();
  }
  if (texture === "grid" || texture === "ruled")
    for (let y = 0; y < height; y += 18) ctx.fillRect(0, y, width, 1);
  if (texture === "grid")
    for (let x = 0; x < width; x += 18) ctx.fillRect(x, 0, 1, height);
  if (texture === "gingham") {
    // The styles count the lying stripes from the bottom.
    for (let y = height; y > 0; y -= 28) ctx.fillRect(0, y - 14, width, 14);
    for (let x = 0; x < width; x += 28) ctx.fillRect(x, 0, 14, height);
  }
}
