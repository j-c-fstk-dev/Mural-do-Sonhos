import { accessClient } from "./access";
import type { Asset } from "./model";

// Photos of the mural in the cloud, one file per photo, in the person's own
// folder of a private Supabase Storage bucket. Everything about where photos
// are kept is in this file, so another storage service can take its place.

const bucket = "mural-photos";
const types = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 3_000_000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function storage() {
  if (!accessClient)
    throw new Error("As fotos na nuvem precisam de uma conta.");
  return accessClient.storage.from(bucket);
}

async function folder() {
  const { data } = await accessClient!.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Entre na sua conta para usar a nuvem.");
  return id;
}

/** Ids of the photos already in the cloud. */
export async function cloudPhotoIds() {
  const owner = await folder();
  const ids = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage().list(owner, {
      limit: 1000,
      offset,
    });
    if (error) throw new Error("Não foi possível ver as fotos da nuvem.");
    for (const file of data) if (uuid.test(file.name)) ids.add(file.name);
    if (data.length < 1000) return ids;
  }
}

export async function uploadPhoto(asset: Asset) {
  const owner = await folder();
  const { error } = await storage().upload(`${owner}/${asset.id}`, asset.blob, {
    contentType: asset.blob.type || "image/jpeg",
    upsert: true,
  });
  if (error)
    throw new Error(
      /payload too large|exceeded/i.test(error.message)
        ? "Uma das fotos é grande demais para a nuvem."
        : "Não foi possível enviar as fotos agora. O app tenta de novo na próxima mudança.",
    );
}

export async function downloadPhoto(
  id: string,
  created_at: string,
): Promise<Asset> {
  const owner = await folder();
  const { data: blob, error } = await storage().download(`${owner}/${id}`);
  if (error || !blob)
    throw new Error("Não foi possível baixar todas as fotos. Tente de novo.");
  if (!types.includes(blob.type) || blob.size > maxBytes)
    throw new Error("Uma foto da nuvem não é válida.");
  const bitmap = await createImageBitmap(blob);
  const asset = {
    id,
    blob,
    width: bitmap.width,
    height: bitmap.height,
    created_at,
  };
  bitmap.close();
  return asset;
}

export async function removePhotos(ids: string[]) {
  if (!ids.length) return;
  const owner = await folder();
  for (let start = 0; start < ids.length; start += 100) {
    const { error } = await storage().remove(
      ids.slice(start, start + 100).map((id) => `${owner}/${id}`),
    );
    if (error) throw new Error("Não foi possível apagar as fotos da nuvem.");
  }
}
