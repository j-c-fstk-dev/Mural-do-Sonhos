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
      Urgency: "normal",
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
