import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const accessEnabled = import.meta.env.VITE_MURAL_ACCESS === "on";
/** Where access is sold (the Hotmart checkout), if set. Only https. */
export const buyUrl = /^https:\/\//.test(
  import.meta.env.VITE_MURAL_BUY_URL ?? "",
)
  ? (import.meta.env.VITE_MURAL_BUY_URL as string)
  : "";
export const accessClient =
  accessEnabled && url && key ? createClient(url, key) : null;

const grantSchema = z.object({
  userId: z.string().uuid(),
  validUntil: z.number().finite(),
  deadline: z.number().finite(),
  checkedAt: z.number().finite(),
  /** When the free trial ends, if that is what this access is. */
  trialUntil: z.number().finite().optional(),
});
export type Grant = z.infer<typeof grantSchema>;
const grantKey = "mural:access:v1";
const accessSchema = z.object({
  valid_until: z.iso.datetime({ offset: true }).nullable(),
  offline_until: z.iso.datetime({ offset: true }).nullable(),
  server_now: z.iso.datetime({ offset: true }),
  trial_until: z.iso.datetime({ offset: true }).nullish(),
});

export function readGrant() {
  try {
    return grantSchema.parse(
      JSON.parse(localStorage.getItem(grantKey) ?? "null"),
    );
  } catch {
    return null;
  }
}

export function saveGrant(grant: Grant | null) {
  try {
    if (grant) localStorage.setItem(grantKey, JSON.stringify(grant));
    else localStorage.removeItem(grantKey);
  } catch {
    // Online access still works when the browser blocks localStorage.
  }
}

export function grantIsValid(
  grant: Grant | null,
  userId: string,
  now = Date.now(),
) {
  return (
    !!grant &&
    grant.userId === userId &&
    now >= grant.checkedAt &&
    now < grant.deadline
  );
}

export function parseAccess(value: unknown, userId: string, checkedAt: number) {
  const { valid_until, offline_until, server_now, trial_until } =
    accessSchema.parse(value);
  if (!valid_until || !offline_until) return null;
  const validUntil = Date.parse(valid_until);
  const serverNow = Date.parse(server_now);
  const lifetime = Math.min(
    Date.parse(offline_until) - serverNow,
    validUntil - serverNow,
    86_400_000,
  );
  return lifetime > 0
    ? {
        userId,
        validUntil,
        checkedAt,
        deadline: checkedAt + lifetime,
        ...(trial_until && { trialUntil: Date.parse(trial_until) }),
      }
    : null;
}

/** The free trial is over and nothing was bought after it. */
export function trialIsOver(value: unknown) {
  const { trial_until, server_now } = accessSchema.parse(value);
  return !!trial_until && Date.parse(trial_until) <= Date.parse(server_now);
}
