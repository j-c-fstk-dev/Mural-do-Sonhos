import { useSyncExternalStore } from "react";
import { accessClient } from "./access";
import {
  cloudPhotoIds,
  downloadPhoto,
  removePhotos,
  uploadPhoto,
} from "./cloudPhotos";
import {
  applyPlan,
  muralIsEmpty,
  muralOf,
  diaryPhotoIds,
  muralPhotoIds,
  planOf,
  planPhotoIds,
  type CloudPlan,
} from "./cloudPlan";
import type { Asset, Workspace } from "./model";
import type { useWorkspace } from "./useWorkspace";

// Automatic cloud copy of the plan, and optionally of the mural with its
// photos. The device stays the main home of everything: the cloud is a copy.
// One copy per account; each save names the copy it started from, and the
// server refuses a save over a copy that another device made since: the
// person then chooses which one to keep.

type Store = ReturnType<typeof useWorkspace>;
type Settings = {
  enabled: boolean;
  /** Whether the mural and its photos go to the cloud too. */
  photos?: boolean;
  /** When the copy this device last saved or restored was saved. */
  syncedAt: string | null;
  /** The copy as it was then, to know if there is anything new to save. */
  hash: string | null;
};
export type CloudStatus =
  | { kind: "off" }
  | { kind: "idle"; savedAt: string | null }
  | { kind: "saving"; detail?: string }
  | { kind: "conflict"; remoteAt: string }
  | { kind: "error"; message: string };
type Copy = { data: unknown; updated_at: string };

const settingsKey = "mural:cloud:v1";
const empty: Settings = { enabled: false, syncedAt: null, hash: null };
export const cloudAvailable = !!accessClient;

function readSettings(): Settings {
  try {
    const value = JSON.parse(localStorage.getItem(settingsKey) ?? "null");
    if (value && typeof value.enabled === "boolean") return value as Settings;
  } catch {
    // Starts off.
  }
  return empty;
}

function writeSettings(settings: Settings) {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
  } catch {
    // The next save tries again.
  }
}

/** Whether the cloud copy is on in this device. */
export function cloudOn() {
  return readSettings().enabled;
}

/** Whether the mural and its photos go to the cloud from this device. */
export function cloudPhotosOn() {
  const settings = readSettings();
  return settings.enabled && !!settings.photos;
}

let status: CloudStatus = readSettings().enabled
  ? { kind: "idle", savedAt: readSettings().syncedAt }
  : { kind: "off" };
const listeners = new Set<() => void>();
function setStatus(next: CloudStatus) {
  status = next;
  for (const listener of listeners) listener();
}
export function useCloudStatus() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}

async function hashOf(data: Workspace, photos: boolean) {
  const bytes = new TextEncoder().encode(JSON.stringify(planOf(data, photos)));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function sameMoment(a: string | null, b: string | null) {
  return !!a && !!b && Date.parse(a) === Date.parse(b);
}

function client() {
  if (!accessClient) throw new Error("A cópia na nuvem precisa de uma conta.");
  return accessClient;
}

function hasMural(copy: Copy | null) {
  return !!(copy?.data as CloudPlan | undefined)?.mural;
}

/** The copy in the cloud, or null. */
export async function fetchCloudCopy() {
  const { data, error } = await client().rpc("mural_cloud_get");
  if (error) throw new Error("Não foi possível ler a cópia da nuvem.");
  return (data ?? null) as Copy | null;
}

/**
 * Sends the photos of the mural and of the diary that the cloud does not
 * have yet. Returns the ones in the cloud that are no longer used, to remove
 * once the new copy is saved.
 */
async function sendPhotos(store: Store, data: Workspace) {
  const needed = planPhotoIds(planOf(data, true));
  const inCloud = await cloudPhotoIds();
  const missing = needed.filter((id) => !inCloud.has(id));
  for (const [index, id] of missing.entries()) {
    setStatus({
      kind: "saving",
      detail: `Enviando fotos: ${index + 1} de ${missing.length}…`,
    });
    const asset = await store.repository.asset(id);
    if (asset) await uploadPhoto(asset);
  }
  const keep = new Set(needed);
  return [...inCloud].filter((id) => !keep.has(id));
}

/**
 * Saves the copy. "changed": only if it changed since the last copy. "now":
 * even if it did not. "replace": over whatever is in the cloud, when the
 * person chose this device's version.
 */
export async function saveCloudCopy(
  store: Store,
  mode: "changed" | "now" | "replace" = "changed",
) {
  const data = store.data;
  if (!data) return;
  const settings = readSettings();
  const force = mode === "replace";
  if (!force && (!settings.enabled || status.kind === "conflict")) return;
  // Keeping this device's version over a copy with photos keeps photos on,
  // with this device's mural.
  let photos = !!settings.photos;
  if (force && !photos && hasMural(await fetchCloudCopy())) photos = true;
  const hash = await hashOf(data, photos);
  if (mode === "changed" && hash === settings.hash) return;
  setStatus({ kind: "saving" });
  try {
    const unused = photos ? await sendPhotos(store, data) : [];
    setStatus({ kind: "saving" });
    const { data: answer, error } = await client().rpc("mural_cloud_save", {
      p_data: planOf(data, photos),
      p_expected: settings.syncedAt,
      p_force: force,
    });
    if (error)
      throw new Error(
        error.code === "42501"
          ? "Seu acesso precisa estar ativo para guardar na nuvem."
          : error.code === "23514"
            ? "O mural ficou grande demais para a nuvem. Tire algumas páginas ou textos longos."
            : "Não foi possível guardar na nuvem agora. O app tenta de novo na próxima mudança.",
      );
    const result = answer as { conflict: boolean; updated_at: string };
    if (result.conflict) {
      setStatus({ kind: "conflict", remoteAt: result.updated_at });
      if (mode === "now")
        throw new Error(
          "Outro aparelho guardou uma versão mais nova. Escolha qual manter.",
        );
      return;
    }
    writeSettings({ enabled: true, photos, syncedAt: result.updated_at, hash });
    setStatus({ kind: "idle", savedAt: result.updated_at });
    // Photos the mural no longer uses: a failure here only leaves extra files.
    await removePhotos(unused).catch(() => {});
  } catch (cause) {
    if (status.kind !== "conflict") {
      const message =
        cause instanceof Error
          ? cause.message
          : "Não foi possível guardar na nuvem agora.";
      setStatus({ kind: "error", message });
    }
    throw cause;
  }
}

/**
 * Puts the cloud copy on this device and keeps saving from it. A copy with
 * the mural brings its photos first, and replaces this device's mural.
 */
export async function restoreCloudCopy(store: Store, known?: Copy) {
  const copy = known ?? (await fetchCloudCopy());
  if (!copy) throw new Error("Não há cópia na nuvem.");
  if (!store.data) throw new Error("Aguarde o carregamento.");
  const next = structuredClone(store.data);
  applyPlan(next, copy.data);
  const mural = (copy.data as CloudPlan).mural;
  const assets: Asset[] = [];
  let removeAssets: string[] = [];
  if (mural) {
    const plan = copy.data as CloudPlan;
    const needed = new Set(planPhotoIds(plan));
    const dates = new Map(
      [...mural.gallery, ...(plan.diary ?? [])].map((photo) => [
        "photo_id" in photo ? (photo.photo_id ?? "") : photo.id,
        photo.created_at,
      ]),
    );
    const missing: string[] = [];
    for (const id of needed)
      if (!(await store.repository.asset(id))) missing.push(id);
    for (const [index, id] of missing.entries()) {
      setStatus({
        kind: "saving",
        detail: `Baixando fotos: ${index + 1} de ${missing.length}…`,
      });
      try {
        assets.push(
          await downloadPhoto(id, dates.get(id) ?? new Date().toISOString()),
        );
      } catch (cause) {
        setStatus({
          kind: "error",
          message: "Não foi possível baixar as fotos. Nada foi mudado.",
        });
        throw cause;
      }
    }
    // Photos of this device's mural, and of its diary when the copy brings
    // a diary, that the copy no longer has.
    removeAssets = [
      ...muralPhotoIds(muralOf(store.data)),
      ...(Array.isArray(plan.diary) ? diaryPhotoIds(store.data.diary) : []),
    ].filter((id) => !needed.has(id));
  }
  await store.mutate((draft) => applyPlan(draft, copy.data), {
    assets,
    removeAssets,
  });
  writeSettings({
    enabled: true,
    photos: !!mural,
    syncedAt: copy.updated_at,
    hash: await hashOf(next, !!mural),
  });
  setStatus({ kind: "idle", savedAt: copy.updated_at });
}

/**
 * When the app opens: takes a newer copy from another device if nothing
 * changed here since the last save, or asks the person if both changed. A
 * mural that is only on this device is never replaced without asking.
 */
export async function checkCloudCopy(store: Store) {
  const settings = readSettings();
  if (!settings.enabled || !store.data) return;
  const { data: remoteAt, error } = await client().rpc(
    "mural_cloud_updated_at",
  );
  if (error) return;
  if (!remoteAt) {
    // Deleted from another device: stop here too. If this device never
    // saved, save its first copy now.
    if (settings.syncedAt) await turnOffCloud();
    else await saveCloudCopy(store).catch(() => {});
    return;
  }
  if (sameMoment(remoteAt as string, settings.syncedAt)) {
    await saveCloudCopy(store).catch(() => {});
    return;
  }
  const unchanged =
    (await hashOf(store.data, !!settings.photos)) === settings.hash;
  if (unchanged) {
    const copy = await fetchCloudCopy().catch(() => null);
    if (!copy) return;
    const ownMural =
      hasMural(copy) && !settings.photos && !muralIsEmpty(store.data);
    if (!ownMural) {
      await restoreCloudCopy(store, copy).catch(() => {});
      return;
    }
  }
  setStatus({ kind: "conflict", remoteAt: remoteAt as string });
}

/**
 * Turns the photos in the cloud on or off. Off: the mural and the photos
 * leave the cloud and stay on this device.
 */
export async function setCloudPhotos(store: Store, on: boolean) {
  const settings = readSettings();
  if (!settings.enabled) throw new Error("Ative primeiro a cópia na nuvem.");
  if (status.kind === "conflict")
    throw new Error("Escolha antes qual versão manter.");
  writeSettings({ ...settings, photos: on });
  try {
    await saveCloudCopy(store, "now");
  } catch (cause) {
    writeSettings({ ...readSettings(), photos: settings.photos });
    throw cause;
  }
  if (!on) await removePhotos([...(await cloudPhotoIds())]);
}

export async function turnOffCloud() {
  writeSettings(empty);
  setStatus({ kind: "off" });
}

/** Deletes the copy and its photos from the cloud, and stops saving. */
export async function deleteCloudCopy() {
  const { error } = await client().rpc("mural_cloud_delete");
  if (error) throw new Error("Não foi possível apagar a cópia da nuvem.");
  await turnOffCloud();
  await removePhotos([...(await cloudPhotoIds())]);
}

let checked = false;
/**
 * Runs after the workspace changes: the first time it checks the cloud,
 * then it saves what changed.
 */
export async function cloudTick(store: Store) {
  if (!readSettings().enabled || !store.data) return;
  if (!checked) {
    checked = true;
    await checkCloudCopy(store);
  } else await saveCloudCopy(store);
}
