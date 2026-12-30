import { boardHeight, muralImageSize } from "./muralFormat";
import { download } from "./download";
import { backupFileName, saveBackupInfo } from "./backupInfo";
export { download } from "./download";
import { BOARD_WIDTH, drawBoardItems } from "./freeBoard";
import {
  drawFilmHoles,
  photoFrameColor,
  photoFrameInsets,
} from "./photoFrames";
import { drawPageBackground, fonts } from "./paper";
import { FILL_FOCUS_Y, photoSource } from "./crop";
import {
  makeId,
  now,
  type Asset,
  type Card,
  type Workspace,
  workspaceSchema,
} from "./model";
import type { Store } from "./useWorkspace";
import type { Repository } from "./repository";
import { z } from "zod";

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
export async function compressImage(file: Blob): Promise<Asset> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
  if (file.size > MAX_IMAGE_SIZE)
    throw new Error("A imagem deve ter no máximo 10 MB.");
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  }).catch(() => {
    throw new Error("Não foi possível abrir essa imagem.");
  });
  try {
    if (bitmap.width * bitmap.height > 50_000_000)
      throw new Error(
        "A imagem é grande demais. Reduza a resolução e tente novamente.",
      );
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new Error("Falha ao preparar a imagem.")),
        "image/jpeg",
        0.8,
      ),
    );
    if (blob.size > 2 * 1024 * 1024)
      throw new Error(
        "A imagem ainda está muito grande. Tente uma imagem menor.",
      );
    return {
      id: makeId(),
      blob,
      width: canvas.width,
      height: canvas.height,
      created_at: now(),
    };
  } finally {
    bitmap.close();
  }
}
export async function importGalleryPhotos(
  files: File[],
  mutate: Store["mutate"],
  onImport?: (data: Workspace, first: Workspace["gallery"][number]) => void,
) {
  if (files.length > 40) throw new Error("A galeria comporta até 40 fotos.");
  const assets: Asset[] = [];
  // Decode one photo at a time to limit memory use on mobile.
  for (const file of files) assets.push(await compressImage(file));
  const photos = assets.map((asset, index) => ({
    id: asset.id,
    label:
      files[index].name.replace(/\.[^.]+$/, "").slice(0, 500) ||
      "Imagem do meu sonho",
    created_at: asset.created_at,
  }));
  await mutate(
    (data) => {
      if (data.gallery.length + photos.length > 40)
        throw new Error(
          "A galeria comporta até 40 fotos. Libere espaço para adicionar mais.",
        );
      data.gallery.push(...photos);
      if (photos[0]) onImport?.(data, photos[0]);
    },
    { assets },
  );
  return photos;
}

export function removeGalleryPhoto(id: string, mutate: Store["mutate"]) {
  return mutate(
    (data) => {
      data.gallery = data.gallery.filter((photo) => photo.id !== id);
      for (const page of [data, ...data.pages]) {
        page.cards = page.cards.filter((card) => card.asset_id !== id);
        page.free_items = page.free_items.filter(
          (item) => item.kind !== "photo" || item.asset_id !== id,
        );
      }
    },
    { removeAssets: [id] },
  );
}

function base64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
async function buildBackup(data: Workspace, repository: Repository) {
  const ids = new Set(
    [...data.gallery, ...data.patterns].map((photo) => photo.id),
  );
  const assets = await repository.assets();
  if ([...ids].some((id) => !assets.some((asset) => asset.id === id)))
    throw new Error(
      "Uma imagem não foi encontrada. Corrija o mural antes de exportar.",
    );
  // Diary photos go too, when they are still on this device.
  for (const entry of data.diary) if (entry.photo_id) ids.add(entry.photo_id);
  const encoded = await Promise.all(
    assets
      .filter((asset) => ids.has(asset.id))
      .map(async (asset) => ({
        id: asset.id,
        width: asset.width,
        height: asset.height,
        created_at: asset.created_at,
        type: asset.blob.type,
        data: await base64(asset.blob),
      })),
  );
  const file = new Blob(
    [
      JSON.stringify({
        format: "mural-dos-sonhos",
        version: 2,
        exported_at: now(),
        workspace: data,
        assets: encoded,
      }),
    ],
    { type: "application/json" },
  );
  if (file.size > 60 * 1024 * 1024)
    throw new Error(
      "A cópia passa de 60 MB. Tire algumas fotos antes de guardar.",
    );
  return file;
}

export async function exportBackup(data: Workspace, repository: Repository) {
  const file = await buildBackup(data, repository);
  const name = backupFileName();
  download(file, name);
  saveBackupInfo({ at: now(), name, size: file.size, method: "download" });
}

function backupShareFile(blob: Blob, name: string) {
  return new File([blob], name, { type: "application/json" });
}

/** Whether this browser can send a backup file through the share menu. */
export function canShareBackup() {
  try {
    return (
      typeof navigator.share === "function" &&
      !!navigator.canShare?.({
        files: [backupShareFile(new Blob(["{}"]), backupFileName())],
      })
    );
  } catch {
    return false;
  }
}

/** Sends the backup through the system share menu. Returns false if cancelled. */
export async function shareBackup(data: Workspace, repository: Repository) {
  const blob = await buildBackup(data, repository);
  const name = backupFileName();
  const file = backupShareFile(blob, name);
  if (!navigator.canShare?.({ files: [file] }))
    throw new Error(
      "Este aparelho não consegue enviar a cópia. Use Baixar cópia.",
    );
  try {
    await navigator.share({
      files: [file],
      title: "Cópia do Mural dos Sonhos",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return false;
    throw error;
  }
  saveBackupInfo({ at: now(), name, size: file.size, method: "share" });
  return true;
}
const backupSchema = z.object({
  format: z.literal("mural-dos-sonhos"),
  version: z.literal(2),
  workspace: workspaceSchema,
  assets: z
    .array(
      z.object({
        id: z.uuid(),
        width: z.number().int().positive().max(1600),
        height: z.number().int().positive().max(1600),
        created_at: z.iso.datetime(),
        type: z.enum(["image/jpeg", "image/png", "image/webp"]),
        data: z
          .string()
          .max(3_000_000)
          .regex(/^[A-Za-z0-9+/]*={0,2}$/),
      }),
    )
    .max(80),
});
export async function readBackup(file: File) {
  if (file.size > 60 * 1024 * 1024)
    throw new Error("O backup deve ter no máximo 60 MB.");
  const parsed = backupSchema.safeParse(JSON.parse(await file.text()));
  if (!parsed.success)
    throw new Error("Este arquivo não é uma cópia válida do Mural dos Sonhos.");
  const { workspace, assets: encoded } = parsed.data;
  if (new Set(encoded.map((asset) => asset.id)).size !== encoded.length)
    throw new Error("O backup contém imagens duplicadas.");
  const assets: Asset[] = [];
  for (const asset of encoded) {
    const bytes = Uint8Array.from(atob(asset.data), (char) =>
      char.charCodeAt(0),
    );
    const blob = new Blob([bytes], { type: asset.type });
    const image = await createImageBitmap(blob).catch(() => {
      throw new Error("O backup contém uma imagem inválida.");
    });
    const valid =
      image.width === asset.width &&
      image.height === asset.height &&
      blob.size <= 2 * 1024 * 1024;
    image.close();
    if (!valid) throw new Error("O backup contém uma imagem fora dos limites.");
    assets.push({
      id: asset.id,
      width: asset.width,
      height: asset.height,
      created_at: asset.created_at,
      blob,
    });
  }
  if (
    [...workspace.gallery, ...workspace.patterns].some(
      (photo) => !assets.some((asset) => asset.id === photo.id),
    )
  )
    throw new Error("O backup está incompleto: uma imagem está faltando.");
  return { workspace, assets };
}
const palette = {
  lavender: "#e8dff2",
  peach: "#f7dfcf",
  sage: "#e0e8da",
  butter: "#f6edc8",
};
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.replace(/\n/g, " ").split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    // Break long strings too, so user text never crosses the card boundary.
    for (const part of word.match(/.{1,24}/gu) || [""]) {
      const next = line ? `${line} ${part}` : part;
      if (ctx.measureText(next).width > width && line) {
        lines.push(line);
        line = part;
      } else line = next;
    }
  }
  if (line) lines.push(line);
  lines
    .slice(0, maxLines)
    .forEach((value, index) =>
      ctx.fillText(
        index === maxLines - 1 && lines.length > maxLines
          ? value.slice(0, -1) + "…"
          : value,
        x,
        y + index * lineHeight,
      ),
    );
}
export async function exportMural(data: Workspace, repository: Repository) {
  download(await renderMural(data, repository), "meu-mural-dos-sonhos.png");
}

export async function renderMural(data: Workspace, repository: Repository) {
  const cards = sortedCards(data.cards);
  const template = data.profile.template;
  const columns = template === "mosaic" ? 4 : 3;
  const gap = template === "mosaic" ? 14 : 20;
  const unitWidth = (1000 - (columns - 1) * gap) / columns;
  const unitHeight = template === "mosaic" ? 270 : 335;
  const occupied = new Set<string>();
  const slots: {
    x: number;
    y: number;
    w: number;
    h: number;
    card?: Card;
    position: number;
  }[] = [];
  const count = Math.max(6, (cards.at(-1)?.position ?? -1) + 1);
  let cursorRow = 0,
    cursorColumn = 0;
  for (let position = 0; position < count; position++) {
    const wide =
      template === "editorial" && position === 0
        ? columns
        : template === "mosaic" && position % 6 === 0
          ? 2
          : 1;
    const tall = template === "mosaic" && position % 6 === 0 ? 2 : 1;
    while (true) {
      if (cursorColumn + wide > columns) {
        cursorColumn = 0;
        cursorRow++;
        continue;
      }
      let free = true;
      for (let dy = 0; dy < tall; dy++)
        for (let dx = 0; dx < wide; dx++)
          if (occupied.has(`${cursorRow + dy}:${cursorColumn + dx}`))
            free = false;
      if (free) break;
      cursorColumn++;
    }
    for (let dy = 0; dy < tall; dy++)
      for (let dx = 0; dx < wide; dx++)
        occupied.add(`${cursorRow + dy}:${cursorColumn + dx}`);
    slots.push({
      x: 40 + cursorColumn * (unitWidth + gap),
      y: 235 + cursorRow * (unitHeight + gap),
      w: unitWidth * wide + gap * (wide - 1),
      h: unitHeight * tall + gap * (tall - 1),
      card: cards.find((card) => card.position === position),
      position,
    });
    cursorColumn += wide;
  }
  const canvas = document.createElement("canvas");
  const naturalHeight = Math.max(...slots.map((slot) => slot.y + slot.h)) + 65;
  const orientation = data.paper.orientation;
  const size = orientation && muralImageSize(orientation);
  canvas.width = size ? size.width : 1080;
  canvas.height = size ? size.height : naturalHeight;
  const height = (canvas.height * 1080) / canvas.width;
  const pageTop = orientation ? 20 : 195;
  const pageHeight = orientation ? height - 40 : naturalHeight - 220;
  const slotScale = orientation ? pageHeight / (naturalHeight - 220) : 1;
  const ctx = canvas.getContext("2d")!;
  await drawPageBackground(
    ctx,
    data.paper,
    canvas.width,
    canvas.height,
    repository,
  );
  ctx.scale(canvas.width / 1080, canvas.width / 1080);
  if (!orientation) {
    ctx.fillStyle = "#463c53";
    ctx.font = "bold 37px Georgia";
    ctx.fillText("Mural dos Sonhos", 40, 65);
    ctx.fillStyle = data.paper.titleColor;
    ctx.font = `24px ${fonts[data.paper.titleFont].family}`;
    await document.fonts.load(ctx.font).catch(() => []);
    wrap(
      ctx,
      data.paper.title || data.dream.description || "Mural dos Sonhos",
      40,
      112,
      1000,
      32,
      3,
    );
  }
  for (const { x, y: naturalY, w, h: naturalH, card, position } of slots) {
    const y = pageTop + (naturalY - 195) * slotScale;
    const h = naturalH * slotScale;
    if (!card) continue;
    ctx.save();
    if (template === "scrapbook") {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate((position % 2 ? 1 : -1) * 0.022);
      ctx.translate(-x - w / 2, -y - h / 2);
    }
    if (orientation) {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    const frame = card.asset_id
      ? (card.frame ?? (template === "polaroid" ? "polaroid" : undefined))
      : undefined;
    const frameColor = photoFrameColor(frame);
    // A frame of its own replaces the layout's card around the photo.
    const ownFrame = !!card.asset_id && !!frame;
    if (!ownFrame) {
      ctx.fillStyle =
        (template === "polaroid" && card.kind !== "image") ||
        template === "clean"
          ? "#fffdf9"
          : palette[card.color];
      ctx.fillRect(x, y, w, h);
    }
    const inset = orientation ? Math.min(14, h * 0.07) : 14;
    const imageHeight = orientation ? h * (card.caption ? 0.72 : 0.88) : h - 95;
    if (card.asset_id) {
      const asset = await repository.asset(card.asset_id);
      if (!asset) throw new Error("Imagem não encontrada. Revise o mural.");
      const source = await photoSource(asset, card.crop, card.shape);
      const image = source;
      const room = {
        x: x + (ownFrame ? 0 : 14),
        y: y + (ownFrame ? 0 : inset),
        w: w - (ownFrame ? 0 : 28),
        h: ownFrame ? imageHeight + inset : imageHeight,
      };
      const border = photoFrameInsets(frame);
      // The frame grows around the photo: its share of the photo's size.
      const grow = {
        w: 1 / (1 - border.side * 2),
        h: 1 / (1 - border.top - border.bottom),
      };
      let photo: { x: number; y: number; w: number; h: number };
      if (card.fill) {
        const outerW = room.w;
        const outerH = room.h;
        photo = {
          x: room.x + outerW * border.side,
          y: room.y + outerH * border.top,
          w: outerW / grow.w,
          h: outerH / grow.h,
        };
      } else {
        const scale = Math.min(
          room.w / (image.width * grow.w),
          room.h / (image.height * grow.h),
        );
        const outerW = image.width * scale * grow.w;
        const outerH = image.height * scale * grow.h;
        const left = room.x + (room.w - outerW) / 2;
        const top = room.y + (ownFrame ? 0 : (room.h - outerH) / 2);
        photo = {
          x: left + outerW * border.side,
          y: top + outerH * border.top,
          w: image.width * scale,
          h: image.height * scale,
        };
      }
      if (frameColor) {
        const outer = {
          x: photo.x - photo.w * grow.w * border.side,
          y: photo.y - photo.h * grow.h * border.top,
          w: photo.w * grow.w,
          h: photo.h * grow.h,
        };
        ctx.save();
        ctx.shadowColor = "#4a3a4e33";
        ctx.shadowBlur = 9;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = frameColor;
        ctx.fillRect(outer.x, outer.y, outer.w, outer.h);
        ctx.restore();
        if (frame === "film")
          drawFilmHoles(
            ctx,
            outer.x,
            outer.y,
            outer.w,
            outer.h,
            photo.y - outer.y,
          );
      }
      const cover = Math.max(photo.w / image.width, photo.h / image.height);
      const focusX = (card.fill ? (card.focus?.x ?? 50) : 50) / 100;
      const focusY = (card.fill ? (card.focus?.y ?? FILL_FOCUS_Y) : 50) / 100;
      ctx.save();
      ctx.beginPath();
      ctx.rect(photo.x, photo.y, photo.w, photo.h);
      ctx.clip();
      ctx.drawImage(
        source.image,
        photo.x + (photo.w - image.width * cover) * focusX,
        photo.y + (photo.h - image.height * cover) * focusY,
        image.width * cover,
        image.height * cover,
      );
      ctx.restore();
      source.close();
    } else {
      ctx.fillStyle = card.textColor ?? "#463c53";
      const scale = (card.textScale ?? 100) / 100;
      const fontSize =
        Math.min(w > 500 ? 32 : 25, orientation ? h * 0.3 : Infinity) * scale;
      const lineHeight = orientation ? fontSize * 1.4 : 35 * scale;
      ctx.font = `${card.italic ? "italic " : ""}${card.bold ? "bold " : ""}${fontSize}px ${card.font ? fonts[card.font].family : "Georgia"}`;
      await document.fonts.load(ctx.font).catch(() => []);
      const align = card.align ?? "left";
      ctx.textAlign = align;
      wrap(
        ctx,
        card.body,
        align === "center"
          ? x + w / 2
          : align === "right"
            ? x + w - 22
            : x + 22,
        y + (orientation ? lineHeight : 50),
        w - 44,
        lineHeight,
        Math.max(
          1,
          Math.floor((imageHeight - (orientation ? inset : 30)) / lineHeight),
        ),
      );
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#463c53";
    ctx.font = `${orientation ? Math.min(19, h * 0.14) : 19}px sans-serif`;
    wrap(
      ctx,
      card.caption,
      x + 16,
      y + h - (orientation ? Math.min(50, h * 0.12) : 50),
      w - 32,
      25,
      orientation ? 1 : 2,
    );
    if (template === "scrapbook" && frame !== "plain") {
      ctx.fillStyle = "#dfcda9b0";
      ctx.translate(x + w / 2, y);
      ctx.rotate(-0.1);
      ctx.fillRect(-37, -9, 74, 23);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(0, orientation ? 0 : pageTop);
  ctx.scale(
    1080 / BOARD_WIDTH,
    (orientation ? height : pageHeight) / boardHeight(orientation),
  );
  await drawBoardItems(
    ctx,
    data.free_items.filter((item) => item.kind !== "photo"),
    repository,
  );
  ctx.restore();
  if (!orientation) {
    ctx.font = "16px sans-serif";
    ctx.fillStyle = "#6c6074";
    ctx.fillText("Um pequeno passo também é caminho.", 40, canvas.height - 20);
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value
          ? resolve(value)
          : reject(new Error("Falha ao exportar o mural.")),
      "image/png",
    ),
  );
  return blob;
}
/** How many spaces a page made with a layout has: rows of six, up to 40. */
export function muralSlots(cards: Card[], extra = 0) {
  const last = cards.reduce((max, card) => Math.max(max, card.position), -1);
  return Math.min(40, Math.max(6, Math.ceil((last + 1) / 6) * 6) + extra);
}
export function sortedCards(cards: Card[]) {
  return [...cards].sort((a, b) => a.position - b.position);
}
