import { createClient } from "npm:@supabase/supabase-js@2";
import {
  dailyReminder,
  gardenReminder,
  type Reminder,
  sessionReminder,
  testReminder,
} from "../_shared/reminders.ts";
import {
  type PushResult,
  type PushTarget,
  sendPush,
} from "../_shared/webpush.ts";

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
