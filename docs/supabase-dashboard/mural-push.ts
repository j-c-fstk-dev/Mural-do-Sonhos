// Cópia independente de mural-push para colar no editor do Supabase.

// Gerada por scripts/build-dashboard-function.mjs. Não edite à mão.

import { createClient } from "npm:@supabase/supabase-js@2";

// Web Push with WebCrypto only (RFC 8291 message encryption, RFC 8292 VAPID),
// so the function needs no library and runs the same in Deno and Node.

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type Vapid = { publicKey: string; privateKey: string; subject: string };

const encoder = new TextEncoder();
/** Bytes backed by a plain ArrayBuffer, as WebCrypto asks. */
type Bytes = Uint8Array<ArrayBuffer>;

export function fromBase64Url(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

export function toBase64Url(bytes: Bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(
    parts.reduce((size, part) => size + part.length, 0),
  );
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** Encrypts one message for a browser subscription (aes128gcm). */
export async function encryptPayload(
  target: Pick<PushTarget, "p256dh" | "auth">,
  payload: Bytes,
  salt = crypto.getRandomValues(new Uint8Array(16)),
) {
  const browserKey = fromBase64Url(target.p256dh);
  const authSecret = fromBase64Url(target.auth);
  if (browserKey.length !== 65 || authSecret.length !== 16)
    throw new Error("Invalid subscription keys.");
  const local = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const localPublic = new Uint8Array(
    await crypto.subtle.exportKey("raw", local.publicKey),
  );
  const browserPublic = await crypto.subtle.importKey(
    "raw",
    browserKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: browserPublic } as EcdhKeyDeriveParams,
      local.privateKey,
      256,
    ),
  );
  const ikm = await hkdf(
    authSecret,
    shared,
    concat(encoder.encode("WebPush: info\0"), browserKey, localPublic),
    32,
  );
  const cek = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: aes128gcm\0"),
    16,
  );
  const nonce = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: nonce\0"),
    12,
  );
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, [
    "encrypt",
  ]);
  // One record: the message and the "last record" delimiter.
  const record = concat(payload, new Uint8Array([2]));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, record),
  );
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = localPublic.length;
  return concat(header, localPublic, encrypted);
}

/** The Authorization header that proves the message comes from this server. */
export async function vapidHeader(
  endpoint: string,
  vapid: Vapid,
  now = Date.now(),
) {
  const publicKey = fromBase64Url(vapid.publicKey);
  if (publicKey.length !== 65) throw new Error("Invalid VAPID public key.");
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      d: vapid.privateKey,
      x: toBase64Url(publicKey.slice(1, 33)),
      y: toBase64Url(publicKey.slice(33, 65)),
      ext: true,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const part = (value: object) =>
    toBase64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 60 * 60,
    sub: vapid.subject,
  })}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      encoder.encode(unsigned),
    ),
  );
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${vapid.publicKey}`;
}

export type PushResult = {
  result: "sent" | "gone" | "failed";
  /** The push service's HTTP status; 0 when the request was not sent. */
  status: number;
  /** Why the push service refused, as it said it, for the logs. */
  detail: string;
};

/** Sends one message. "gone" means the browser unsubscribed: forget it. */
export async function sendPush(
  target: PushTarget,
  message: unknown,
  vapid: Vapid,
  ttlSeconds = 3600,
): Promise<PushResult> {
  const body = await encryptPayload(
    target,
    encoder.encode(JSON.stringify(message)),
  );
  const response = await fetch(target.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidHeader(target.endpoint, vapid),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttlSeconds),
      Urgency: "high",
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const status = response.status;
  if (response.ok) {
    await response.body?.cancel();
    return { result: "sent", status, detail: "" };
  }
  const detail = (await response.text().catch(() => "")).slice(0, 300);
  return {
    result: status === 404 || status === 410 ? "gone" : "failed",
    status,
    detail,
  };
}

// Reminder texts. They never mention the person's plan: the server only knows
// when the app was last opened, when a session starts and the last day the
// plant was cared for.

export type Reminder = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

const title = "Mural dos Sonhos";

// Grouped by how many days the app has not been opened.
const tiers: { upTo: number; messages: string[] }[] = [
  {
    upTo: 1,
    messages: [
      "Mais um passo hoje e seu sonho fica mais perto. ✦",
      "Que tal 5 minutinhos para o seu sonho hoje?",
      "Seu próximo passo está esperando por você.",
      "Um passo pequeno hoje vale mais que um passo grande nunca.",
      "Você começou algo bonito. Bora continuar?",
      "Hoje é um bom dia para avançar no seu sonho.",
      "Constância vence pressa. Dê o passo de hoje.",
      "Abra seu mural e veja o quanto você já caminhou.",
      "Seu sonho cresce um pouquinho a cada dia que você aparece.",
      "Lembrete carinhoso: seu plano conta com você hoje.",
    ],
  },
  {
    upTo: 3,
    messages: [
      "Seu sonho continua te esperando. Que tal 5 minutinhos?",
      "Faz uns dias que a gente não se vê. Seu próximo passo segue aqui.",
      "Recomeçar é parte do caminho. Um passo pequeno já conta.",
      "Seu mural sentiu sua falta. Vamos dar o passo de hoje?",
      "Não precisa ser perfeito, só precisa continuar.",
      "Dois minutos hoje já mantêm seu sonho em movimento.",
      "Lembra por que você começou? Seu sonho ainda está aqui.",
      "Um passo de cada vez. O de hoje pode ser bem pequeno.",
    ],
  },
  {
    upTo: 7,
    messages: [
      "Pequenos passos, repetidos, viram grandes conquistas. Volte quando puder.",
      "A vida às vezes aperta. Seu sonho espera você sem pressa.",
      "Que tal olhar seu mural hoje e escolher um passo bem pequeno?",
      "Todo sonho realizado teve dias de pausa. O importante é voltar.",
      "Seu plano está guardado do jeito que você deixou.",
      "Um recomeço leve: abra o app e veja só o próximo passo.",
      "Você não perdeu nada. Pode continuar exatamente de onde parou.",
      "Seu eu do futuro vai agradecer pelo passo de hoje.",
    ],
  },
  {
    upTo: 29,
    messages: [
      "Tudo bem dar uma pausa. Seu plano está guardado do jeito que você deixou.",
      "Seu sonho ainda importa. Quando quiser, ele está aqui.",
      "Que tal rever seu mural? Às vezes é só disso que a gente precisa.",
      "Sonhos não têm prazo de validade. Volte quando fizer sentido.",
      "Um passo pequeno pode reacender tudo. Seu plano te espera.",
      "Seu mural continua aqui, com tudo o que você sonhou.",
    ],
  },
];

const farewell =
  "Vamos dar um tempo nos lembretes. Seu sonho e seu plano continuam guardados aqui para quando você quiser voltar. ✦";

/** Days since 1970 in UTC: rotates the texts so the same one never repeats. */
function dayNumber(now: Date) {
  return Math.floor(now.getTime() / 86_400_000);
}

export function dailyReminder(daysAway: number, now = new Date()): Reminder {
  const tier = tiers.find((item) => daysAway <= item.upTo);
  const body = tier
    ? tier.messages[dayNumber(now) % tier.messages.length]
    : farewell;
  return { title, body, url: "/#/hoje", tag: "mural-daily" };
}

/** The plant went without care: 2 days thirsty, 3 wilting, 5 dry. */
export function gardenReminder(careAway: number): Reminder {
  const body =
    careAway <= 2
      ? "Sua planta está com sede. 💧 Um passo, uma linha no diário ou um toque em Regar já resolvem."
      : careAway <= 4
        ? "Sua planta está murchando. Que tal cuidar dela hoje? Bastam 2 minutinhos."
        : "Sua planta secou, mas ainda dá tempo: volte a cuidar e ela se recupera. 🌱";
  return { title, body, url: "/#/jardim", tag: "mural-garden" };
}

export function sessionReminder(): Reminder {
  return {
    title,
    body: "Sua sessão começa em 15 minutos. Já deixa tudo pronto. ✦",
    url: "/#/hoje",
    tag: "mural-session",
  };
}

export function testReminder(): Reminder {
  return {
    title,
    body: "Pronto! Os lembretes estão funcionando neste aparelho. ✦",
    url: "/#/ajustes",
    tag: "mural-test",
  };
}

// Sends reminders. Called every 5 minutes by pg_cron with the
// x-cron-secret header, or by the app with the person's session to send a
// test message to this browser.
type Due = PushTarget & { kind: string; days_away: number };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  // The browser asks before the app's test call. A 204 cannot carry a body.
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Use POST." });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapid = {
    publicKey: Deno.env.get("MURAL_PUSH_VAPID_PUBLIC_KEY")?.trim() ?? "",
    privateKey: Deno.env.get("MURAL_PUSH_VAPID_PRIVATE_KEY")?.trim() ?? "",
    subject: Deno.env.get("MURAL_PUSH_SUBJECT")?.trim() ?? "",
  };
  const cronSecret = Deno.env.get("MURAL_PUSH_CRON_SECRET")?.trim();
  if (
    !url ||
    !serviceKey ||
    !vapid.publicKey ||
    !vapid.privateKey ||
    !/^(mailto:|https:\/\/)/.test(vapid.subject) ||
    !cronSecret
  ) {
    console.warn("mural-push config");
    return reply(503, { error: "Lembretes indisponíveis." });
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });

  async function deliver(
    targets: PushTarget[],
    message: (t: PushTarget) => Reminder,
  ) {
    const results: PushResult[] = [];
    // A few at a time, so one slow push service does not hold up the rest.
    for (let i = 0; i < targets.length; i += 20) {
      const batch = targets.slice(i, i + 20);
      const settled = await Promise.allSettled(
        batch.map((target) => {
          const reminder = message(target);
          // A phone that is off or saving battery gets it when it is back: a
          // session only before it starts, the others within four hours.
          const ttl = reminder.tag === "mural-session" ? 900 : 4 * 3600;
          return sendPush(target, reminder, vapid, ttl);
        }),
      );
      for (const item of settled)
        results.push(
          item.status === "fulfilled"
            ? item.value
            : {
                result: "failed",
                status: 0,
                detail:
                  item.reason instanceof Error
                    ? `${item.reason.name}: ${item.reason.message}`
                    : "error",
              },
        );
    }
    const failures = results.filter((item) => item.result === "failed");
    for (const failure of failures)
      console.warn("mural-push rejected", failure.status, failure.detail);
    const gone = targets
      .filter((_, index) => results[index].result === "gone")
      .map((target) => target.endpoint);
    if (gone.length)
      await admin.rpc("mural_push_forget", { p_endpoints: gone });
    return {
      sent: results.filter((item) => item.result === "sent").length,
      gone: gone.length,
      failed: failures.length,
      problem: failures[0] ?? results.find((item) => item.result === "gone"),
    };
  }

  if (req.headers.get("x-cron-secret") === cronSecret) {
    const { data, error } = await admin.rpc("mural_push_due");
    if (error) {
      console.warn("mural-push due", error.message);
      return reply(500, { error: "Não foi possível ler os lembretes." });
    }
    const due = (data ?? []) as Due[];
    const now = new Date();
    const byEndpoint = new Map(due.map((item) => [item.endpoint, item]));
    const summary = await deliver(due, (target) => {
      const item = byEndpoint.get(target.endpoint) as Due;
      return item.kind === "session"
        ? sessionReminder()
        : item.kind === "garden"
          ? gardenReminder(item.days_away)
          : dailyReminder(item.days_away, now);
    });
    console.log("mural-push sent", JSON.stringify(summary));
    return reply(200, summary);
  }

  // A test from the app: only to the caller's own browser.
  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer "))
    return reply(401, { error: "Sessão inválida." });
  const {
    data: { user },
  } = await admin.auth.getUser(authorization.slice(7));
  if (!user) return reply(401, { error: "Sessão inválida." });
  let endpoint: unknown;
  try {
    endpoint = (await req.json())?.endpoint;
  } catch {
    endpoint = null;
  }
  if (typeof endpoint !== "string" || endpoint.length > 1000)
    return reply(400, { error: "Aparelho inválido." });
  const { data, error } = await admin.rpc("mural_push_test_target", {
    p_user: user.id,
    p_endpoint: endpoint,
  });
  if (error) return reply(500, { error: "Não foi possível enviar o teste." });
  const targets = (data ?? []) as PushTarget[];
  if (!targets.length)
    return reply(429, { error: "Aguarde um pouco antes de testar de novo." });
  const { problem, ...summary } = await deliver(targets, testReminder);
  return summary.sent
    ? reply(200, summary)
    : reply(502, {
        error: "O serviço de notificações não aceitou o envio.",
        status: problem?.status ?? 0,
        detail: problem?.detail ?? "",
      });
});
