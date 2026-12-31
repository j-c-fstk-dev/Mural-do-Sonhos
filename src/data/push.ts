import { accessClient } from "./access";
import { localDate, type Workspace } from "./model";
import { upcomingSessions } from "./routines";
import { careDays } from "./garden";
import { pushNote, writePushNote } from "./pushNote";

// Reminders by Web Push. The server gets this browser's subscription, the
// chosen times, the time zone, when the app was opened and when sessions
// start. Never titles or notes: the step of today is written in the reminder by
// this device, from a note that stays on it (pushNote.ts).

const publicKey = (
  import.meta.env.VITE_MURAL_PUSH_PUBLIC_KEY as string | undefined
)?.trim();
/** Reminders need the account service and the server's public key. */
export const pushConfigured = !!accessClient && !!publicKey;

export type PushSettings = {
  enabled: boolean;
  /** Up to two daily times, "HH:MM". */
  times: string[];
  sessions: boolean;
  /** Tell when the plant is thirsty. Older settings have no value: on. */
  garden?: boolean;
  /** Ask about the step of today by its name. Older settings: on. */
  steps?: boolean;
  /** Turned off by the person (true), or only by signing out (false). */
  off?: boolean;
};
const settingsKey = "mural:push:v1";
const seenKey = "mural:push:seen";
const sessionsKey = "mural:push:sessions";
const gardenKey = "mural:push:garden";
const inviteKey = "mural:push:invite";
/** The settings changed: the app sends what the server needs again. */
export const pushChanged = "mural:push-changed";
export const defaultPushSettings: PushSettings = {
  enabled: false,
  times: ["19:00"],
  sessions: true,
  garden: true,
  steps: true,
};

export function readPushSettings(): PushSettings {
  try {
    const value = JSON.parse(localStorage.getItem(settingsKey) ?? "null");
    if (
      value &&
      typeof value.enabled === "boolean" &&
      Array.isArray(value.times) &&
      typeof value.sessions === "boolean"
    )
      return value as PushSettings;
  } catch {
    // Settings stay at their defaults.
  }
  return defaultPushSettings;
}

function writePushSettings(settings: PushSettings) {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
    localStorage.removeItem(sessionsKey);
    localStorage.removeItem(gardenKey);
  } catch {
    // The server keeps the settings that matter.
  }
  window.dispatchEvent(new Event(pushChanged));
}

function isIos() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** "ios-install": iPhone and iPad only notify from the Home Screen app. */
export function pushSupport(): "ok" | "ios-install" | "unsupported" {
  const ready =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (ready) return "ok";
  return isIos() ? "ios-install" : "unsupported";
}

function minutesOf(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function keyBytes(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function sameKey(key: ArrayBuffer | null, expected: Uint8Array) {
  if (!key) return false;
  const bytes = new Uint8Array(key);
  return (
    bytes.length === expected.length &&
    bytes.every((byte, index) => byte === expected[index])
  );
}

async function registration() {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error("Recarregue a página e tente de novo.")),
      10_000,
    ),
  );
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

async function subscription() {
  if (pushSupport() !== "ok") return null;
  return (await registration()).pushManager.getSubscription();
}

/** Asks for permission if needed, subscribes and saves the settings. */
export async function savePush(
  settings: Omit<PushSettings, "enabled" | "off">,
) {
  if (!accessClient || !publicKey) throw new Error("Lembretes indisponíveis.");
  if (pushSupport() !== "ok")
    throw new Error("Este navegador não recebe notificações.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      "As notificações não foram permitidas. Libere nas configurações do navegador para este site.",
    );
  const worker = await registration();
  const serverKey = keyBytes(publicKey);
  const existing = await worker.pushManager.getSubscription();
  // A subscription made with another key is refused by the push service:
  // replace it.
  if (existing && !sameKey(existing.options.applicationServerKey, serverKey)) {
    await accessClient.rpc("mural_push_remove", {
      p_endpoint: existing.endpoint,
    });
    await existing.unsubscribe().catch(() => false);
  }
  const reusable =
    existing && sameKey(existing.options.applicationServerKey, serverKey)
      ? existing
      : null;
  const current =
    reusable ??
    (await worker.pushManager
      .subscribe({
        userVisibleOnly: true,
        applicationServerKey: serverKey,
      })
      .catch((cause: unknown) => {
        // Brave turns off the push service unless the person allows it.
        throw new Error(
          cause instanceof DOMException && cause.name === "AbortError"
            ? 'Seu navegador bloqueou o serviço de notificações. No Brave, ative "Usar os serviços do Google para mensagens push" em brave://settings/privacy e reinicie o navegador.'
            : "O navegador não conseguiu ativar as notificações. Tente de novo.",
        );
      }));
  const { endpoint, keys } = current.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth)
    throw new Error("O navegador não criou a inscrição. Tente de novo.");
  const times = [...new Set(settings.times)].slice(0, 2);
  const { error } = await accessClient.rpc("mural_push_save", {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    p_daily_minutes: times.map(minutesOf),
    p_session_alerts: settings.sessions,
  });
  if (error)
    throw new Error(
      error.code === "42501"
        ? "Seu acesso precisa estar ativo para receber lembretes."
        : "Não foi possível salvar os lembretes. Tente de novo.",
    );
  writePushSettings({
    enabled: true,
    times,
    sessions: settings.sessions,
    garden: settings.garden !== false,
    steps: settings.steps !== false,
  });
}

/**
 * Stops reminders on this browser. Best effort on the server. After signing
 * out they come back with the next sign-in; turned off, they stay off.
 */
export async function stopPush(signingOut = false) {
  await writePushNote(null).catch(() => {});
  const current = await subscription().catch(() => null);
  if (current && accessClient)
    await accessClient.rpc("mural_push_remove", {
      p_endpoint: current.endpoint,
    });
  await current?.unsubscribe().catch(() => false);
  writePushSettings({
    ...readPushSettings(),
    enabled: false,
    off: !signingOut,
  });
}

/**
 * Browsers renew or drop a subscription by themselves, and then reminders
 * stop without a word. Once a day, makes sure this one is still saved.
 */
async function keepPush() {
  const settings = readPushSettings();
  if (!settings.enabled && settings.off !== false) return;
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return;
  await savePush(settings);
}

/** Whether to offer reminders at home: twice at most, a week apart. */
export function wantsPushInvite(now = Date.now()) {
  const settings = readPushSettings();
  if (!pushConfigured || settings.enabled || settings.off) return false;
  const support = pushSupport();
  if (support === "unsupported") return false;
  if (support === "ok" && Notification.permission === "denied") return false;
  try {
    const said = JSON.parse(localStorage.getItem(inviteKey) ?? "[]");
    return (
      Array.isArray(said) &&
      said.length < 2 &&
      (!said.length || now - said.at(-1) > 7 * 86_400_000)
    );
  } catch {
    return false;
  }
}

export function dismissPushInvite(now = Date.now()) {
  try {
    const said = JSON.parse(localStorage.getItem(inviteKey) ?? "[]");
    localStorage.setItem(inviteKey, JSON.stringify([...said, now]));
  } catch {
    // It may be offered again.
  }
}

/** The note with the step of today, only on this device. */
export async function syncPushNote(data: Workspace) {
  const settings = readPushSettings();
  if (!settings.enabled) return;
  await writePushNote(settings.steps === false ? null : pushNote(data));
}

export async function sendTestPush() {
  const current = await subscription();
  if (!current || !accessClient)
    throw new Error("Ative os lembretes antes de testar.");
  const { error } = await accessClient.functions.invoke("mural-push", {
    body: { endpoint: current.endpoint },
  });
  if (error) {
    const response = error.context as Response | undefined;
    const status = response?.status;
    if (status === 502) {
      const reason = (await response!.json().catch(() => null)) as {
        status?: number;
        detail?: string;
      } | null;
      throw new Error(
        `O serviço de notificações recusou o envio${
          reason?.status ? ` (${reason.status})` : ""
        }${reason?.detail ? `: ${reason.detail}` : ""}. ${
          reason?.status === 403 || reason?.status === 401
            ? "As chaves não combinam: confira se as duas chaves dos Secrets e a da Netlify são do mesmo par, depois toque em Desativar e em Ativar lembretes."
            : !reason?.status
              ? "Confira as chaves VAPID nos Secrets da função mural-push."
              : "Veja os logs da função mural-push."
        }`,
      );
    }
    throw new Error(
      status === 429
        ? "Aguarde meio minuto antes de testar de novo."
        : status === 503
          ? "O servidor ainda não tem a configuração dos lembretes. Confira os Secrets da função mural-push."
          : status === 404
            ? "A função mural-push não foi encontrada no Supabase."
            : status === 401
              ? "Sua sessão venceu. Saia e entre de novo para testar."
              : status
                ? `O teste não foi enviado (erro ${status}). Veja os logs da função mural-push.`
                : "Não foi possível falar com a função mural-push. Confira se ela foi publicada.",
    );
  }
}

/** Tells the server the app was opened today, once a day. */
export async function markPushSeen(today = localDate()) {
  if (!accessClient || localStorage.getItem(seenKey) === today) return;
  await keepPush().catch(() => {});
  if (!readPushSettings().enabled) return;
  const { error } = await accessClient.rpc("mural_push_seen");
  if (!error) localStorage.setItem(seenKey, today);
}

/** Sends the session times when they changed since the last time. */
export async function syncPushSessions(data: Workspace) {
  const settings = readPushSettings();
  if (!accessClient || !settings.enabled) return;
  const starts = settings.sessions ? upcomingSessions(data) : [];
  const key = JSON.stringify(starts);
  if (localStorage.getItem(sessionsKey) === key) return;
  const { error } = await accessClient.rpc("mural_push_sessions", {
    p_starts: starts,
  });
  if (!error) localStorage.setItem(sessionsKey, key);
}

/**
 * Tells the server whether there is a plant to remind about and the last day
 * it was cared for. Only that day: never what was done.
 */
export async function syncPushGarden(data: Workspace, today = localDate()) {
  const settings = readPushSettings();
  if (!accessClient || !settings.enabled) return;
  const planted = settings.garden !== false && !!data.garden.plant;
  const lastCare = planted
    ? ([...careDays(data)]
        .filter((day) => day <= today)
        .sort()
        .at(-1) ?? data.garden.planted_on)
    : null;
  const key = JSON.stringify([planted, lastCare]);
  if (localStorage.getItem(gardenKey) === key) return;
  const { error } = await accessClient.rpc("mural_push_garden", {
    p_planted: planted,
    p_last_care: lastCare,
  });
  if (!error) localStorage.setItem(gardenKey, key);
}
