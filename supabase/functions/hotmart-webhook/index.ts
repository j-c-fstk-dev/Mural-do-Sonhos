import { createClient } from "npm:@supabase/supabase-js@2";
import { purchaseChange } from "../_shared/hotmart.ts";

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
