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
