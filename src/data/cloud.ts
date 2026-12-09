import { useSyncExternalStore } from "react";
import { accessClient } from "./access";
import { applyPlan, planOf } from "./cloudPlan";
import type { Workspace } from "./model";
import type { useWorkspace } from "./useWorkspace";

// Automatic cloud copy of the plan. One copy per account; each save names
// the copy it started from, and the server refuses a save over a copy that
// another device made since: the person then chooses which one to keep.

type Store = ReturnType<typeof useWorkspace>;
type Settings = {
  enabled: boolean;
  /** When the copy this device last saved or restored was saved. */
  syncedAt: string | null;
  /** The plan as it was then, to know if there is anything new to save. */
  hash: string | null;
};
export type CloudStatus =
  | { kind: "off" }
  | { kind: "idle"; savedAt: string | null }
  | { kind: "saving" }
  | { kind: "conflict"; remoteAt: string }
  | { kind: "error"; message: string };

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

async function hashOf(data: Workspace) {
  const bytes = new TextEncoder().encode(JSON.stringify(planOf(data)));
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

/** The copy in the cloud, or null. */
export async function fetchCloudCopy() {
  const { data, error } = await client().rpc("mural_cloud_get");
  if (error) throw new Error("Não foi possível ler a cópia da nuvem.");
  return (data ?? null) as { data: unknown; updated_at: string } | null;
}

/**
 * Saves the plan. "changed": only if it changed since the last copy. "now":
 * even if it did not. "replace": over whatever is in the cloud, when the
 * person chose this device's version.
 */
export async function saveCloudCopy(
  data: Workspace,
  mode: "changed" | "now" | "replace" = "changed",
) {
  const settings = readSettings();
  const force = mode === "replace";
  if (!force && (!settings.enabled || status.kind === "conflict")) return;
  const hash = await hashOf(data);
  if (mode === "changed" && hash === settings.hash) return;
  setStatus({ kind: "saving" });
  const { data: answer, error } = await client().rpc("mural_cloud_save", {
    p_data: planOf(data),
    p_expected: settings.syncedAt,
    p_force: force,
  });
  if (error) {
    const message =
      error.code === "42501"
        ? "Seu acesso precisa estar ativo para guardar na nuvem."
        : "Não foi possível guardar na nuvem agora. O app tenta de novo na próxima mudança.";
    setStatus({ kind: "error", message });
    throw new Error(message);
  }
  const result = answer as { conflict: boolean; updated_at: string };
  if (result.conflict) {
    setStatus({ kind: "conflict", remoteAt: result.updated_at });
    if (mode === "now")
      throw new Error(
        "Outro aparelho guardou uma versão mais nova. Escolha qual manter.",
      );
    return;
  }
  writeSettings({ enabled: true, syncedAt: result.updated_at, hash });
  setStatus({ kind: "idle", savedAt: result.updated_at });
}

/** Puts the cloud copy on this device and keeps saving from it. */
export async function restoreCloudCopy(store: Store) {
  const copy = await fetchCloudCopy();
  if (!copy) throw new Error("Não há cópia na nuvem.");
  if (!store.data) throw new Error("Aguarde o carregamento.");
  const next = structuredClone(store.data);
  applyPlan(next, copy.data);
  await store.mutate((draft) => applyPlan(draft, copy.data));
  writeSettings({
    enabled: true,
    syncedAt: copy.updated_at,
    hash: await hashOf(next),
  });
  setStatus({ kind: "idle", savedAt: copy.updated_at });
}

/**
 * When the app opens: takes a newer copy from another device if nothing
 * changed here since the last save, or asks the person if both changed.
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
    else await saveCloudCopy(store.data).catch(() => {});
    return;
  }
  if (sameMoment(remoteAt as string, settings.syncedAt)) {
    await saveCloudCopy(store.data).catch(() => {});
    return;
  }
  if ((await hashOf(store.data)) === settings.hash)
    await restoreCloudCopy(store);
  else setStatus({ kind: "conflict", remoteAt: remoteAt as string });
}

export async function turnOffCloud() {
  writeSettings(empty);
  setStatus({ kind: "off" });
}

/** Deletes the copy in the cloud and stops saving. */
export async function deleteCloudCopy() {
  const { error } = await client().rpc("mural_cloud_delete");
  if (error) throw new Error("Não foi possível apagar a cópia da nuvem.");
  await turnOffCloud();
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
  } else await saveCloudCopy(store.data);
}
