import { download } from "./download";
import { backupFileName, saveBackupInfo } from "./backupInfo";
export { download } from "./download";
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
/** How many spaces a page made with a layout has: rows of six, up to 40. */
export function muralSlots(cards: Card[], extra = 0) {
  const last = cards.reduce((max, card) => Math.max(max, card.position), -1);
  return Math.min(40, Math.max(6, Math.ceil((last + 1) / 6) * 6) + extra);
}
export function sortedCards(cards: Card[]) {
  return [...cards].sort((a, b) => a.position - b.position);
}
