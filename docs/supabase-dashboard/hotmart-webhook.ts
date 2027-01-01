// Cópia independente de hotmart-webhook para colar no editor do Supabase.

// Gerada por scripts/build-dashboard-function.mjs. Não edite à mão.

import { createClient } from "npm:@supabase/supabase-js@2";

// What a Hotmart webhook event (version 2.0.0) means for access. Pure, so
// it can be tested without the network.

export type PurchaseChange =
  | { kind: "ignore"; reason: string }
  | {
      kind: "record";
      event: string;
      eventId: string | null;
      eventAt: string;
      transaction: string | null;
      email: string;
      /** active: give access; revoked: end it now; ends: end it at validUntil. */
      status: "active" | "revoked" | "ends";
      validUntil: string;
      /** The path tried on the sales page (src/data/startedDream.ts). */
      startedPath: string | null;
    };

// A paid purchase gives access.
const approved = new Set(["PURCHASE_APPROVED", "PURCHASE_COMPLETE"]);
// Money given back ends access at once.
const revoked = new Set([
  "PURCHASE_REFUNDED",
  "PURCHASE_CHARGEBACK",
  "PURCHASE_CANCELED",
]);
// A subscription cancelled: access stays until the period paid ends.
const cancelled = new Set(["SUBSCRIPTION_CANCELLATION"]);

// A few days past the next charge, so a late renewal doesn't lock anyone out.
const graceDays = 3;
const day = 24 * 60 * 60 * 1000;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

/** Hotmart sends dates as milliseconds since 1970; ISO text also works. */
function dateOf(value: unknown) {
  const time =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : typeof value === "string"
          ? Date.parse(value)
          : NaN;
  return Number.isFinite(time) && time > 0 ? new Date(time) : null;
}

function text(value: unknown) {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";
}

/** The sales page sends "sonho" and the path's code; other marks are not ours. */
function startedPath(purchase: Record<string, unknown>) {
  const mark = text(record(purchase.origin).sck).toLowerCase();
  return mark.match(/^sonho([a-z0-9]{1,24})$/)?.[1] ?? null;
}

export function purchaseChange(
  body: Record<string, unknown>,
  options: { products: string[]; days: number; now: Date },
): PurchaseChange {
  const event = text(body.event).toUpperCase();
  if (!approved.has(event) && !revoked.has(event) && !cancelled.has(event))
    return { kind: "ignore", reason: event || "no event" };
  const data = record(body.data);
  const product = text(record(data.product).id);
  if (options.products.length && !options.products.includes(product))
    return { kind: "ignore", reason: `product ${product || "unknown"}` };
  const purchase = record(data.purchase);
  const email = text(
    record(data.buyer).email || record(data.subscriber).email,
  ).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320)
    return { kind: "ignore", reason: "no e-mail" };
  const transaction = text(purchase.transaction) || null;
  const eventAt = dateOf(body.creation_date) ?? options.now;
  const eventId = text(body.id) || null;
  const nextCharge =
    dateOf(purchase.date_next_charge) ?? dateOf(data.date_next_charge);

  if (cancelled.has(event))
    return {
      kind: "record",
      event,
      eventId,
      eventAt: eventAt.toISOString(),
      transaction: null,
      email,
      status: "ends",
      validUntil: (nextCharge ?? options.now).toISOString(),
      startedPath: null,
    };
  if (!transaction) return { kind: "ignore", reason: "no transaction" };
  const validUntil = revoked.has(event)
    ? options.now
    : nextCharge
      ? new Date(nextCharge.getTime() + graceDays * day)
      : new Date(options.now.getTime() + options.days * day);
  return {
    kind: "record",
    event,
    eventId,
    eventAt: eventAt.toISOString(),
    transaction,
    email,
    status: revoked.has(event) ? "revoked" : "active",
    validUntil: validUntil.toISOString(),
    startedPath: startedPath(purchase),
  };
}

// Hotmart calls this on each sale event (webhook version 2.0.0). It is
// deployed without JWT checks: the hottok, a secret only Hotmart and this
// function know, proves who is calling. Access is given by the buyer's
// e-mail, to whoever signs in with it (see docs/VENDA.md).

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Compares secrets without telling, by the time it takes, how much matched. */
function sameSecret(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++)
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, { error: "Use POST." });
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const hottok = Deno.env.get("HOTMART_HOTTOK")?.trim();
  if (!url || !serviceKey || !hottok) {
    console.warn("hotmart-webhook config");
    return reply(503, { error: "Not configured." });
  }

  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 200_000) return reply(413, { error: "Too large." });
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "Invalid JSON." });
  }
  const sent =
    req.headers.get("x-hotmart-hottok") ??
    (typeof body.hottok === "string" ? body.hottok : "");
  if (!sameSecret(sent.trim(), hottok)) {
    // Says which, never the value: no hottok sent, or a different one.
    console.warn("hotmart hottok", sent ? "different" : "missing");
    return reply(401, { error: "Denied." });
  }

  const products = (Deno.env.get("HOTMART_PRODUCT_IDS") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const days = Number(Deno.env.get("MURAL_ACCESS_DAYS") ?? "365");
  const change = purchaseChange(body, {
    products,
    days: Number.isFinite(days) && days > 0 ? days : 365,
    now: new Date(),
  });
  // Events that don't change access get a 200, so Hotmart stops sending.
  if (change.kind === "ignore") {
    console.log("hotmart ignored", change.reason);
    return reply(200, { ok: true, ignored: change.reason });
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.rpc("mural_record_purchase", {
    p_provider: "hotmart",
    p_event_id: change.eventId,
    p_event: change.event,
    p_event_at: change.eventAt,
    p_transaction: change.transaction,
    p_email: change.email,
    p_status: change.status,
    p_valid_until: change.validUntil,
  });
  if (error) {
    // A 500 makes Hotmart try again later.
    console.error("hotmart record", error.code, error.message);
    return reply(500, { error: "Not saved." });
  }
  if (change.status === "active" && change.startedPath) {
    // Only a kindness for the first visit: a failure here changes nothing.
    const path = await admin.rpc("mural_purchase_path", {
      p_provider: "hotmart",
      p_transaction: change.transaction,
      p_path: change.startedPath,
    });
    if (path.error) console.warn("hotmart path", path.error.code);
  }
  console.log("hotmart", change.event, data);
  return reply(200, { ok: true, result: data });
});
