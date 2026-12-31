/*
 * Anonymous counts (docs/METRICAS.md). Each call only adds one to a total of
 * the day: it carries the name of what happened, never who did it, nor
 * anything the person wrote. No account goes along, even when signed in.
 * The device remembers what it has already told, to tell it only once.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
/** Only the real site counts: not the previews nor a developer's machine. */
export const metricsAvailable =
  !!url &&
  !!key &&
  (location.hostname === "muraldossonhos.netlify.app" ||
    import.meta.env.VITE_MURAL_METRICS === "on");

const KEY = "mural:metrics:v1";
type Told = {
  /** The person asked not to be counted. */
  off?: boolean;
  /** The first day the app was opened on this device. */
  first?: string;
  /** What was told, and the day it was. */
  sent: Record<string, string>;
};

function read(): Told {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (value && typeof value.sent === "object" && value.sent) return value;
  } catch {
    // Nothing saved that can be read.
  }
  return { sent: {} };
}

function write(change: (told: Told) => void) {
  try {
    const told = read();
    change(told);
    localStorage.setItem(KEY, JSON.stringify(told));
    return true;
  } catch {
    return false;
  }
}

export function metricsOn() {
  return !read().off;
}
export function setMetricsOn(on: boolean) {
  write((told) => {
    told.off = !on;
  });
}

/** The day the app was first opened here; from now on, it is remembered. */
export function firstDay(today: string) {
  const { first } = read();
  if (first) return first;
  write((told) => {
    told.first = today;
  });
  return today;
}

async function send(name: string, detail: string) {
  try {
    const answer = await fetch(`${url}/rest/v1/rpc/mural_count`, {
      method: "POST",
      headers: { apikey: key!, "content-type": "application/json" },
      body: JSON.stringify({ p_name: name, p_detail: detail }),
      credentials: "omit",
      // A click that leaves the page still counts.
      keepalive: true,
    });
    return answer.ok;
  } catch {
    return false;
  }
}

/** Counts it every time. */
export function count(name: string, detail = "") {
  if (metricsAvailable && metricsOn()) void send(name, detail);
}

const trying = new Set<string>();

/**
 * Counts it once on this device, or once a day when `day` is given. What
 * could not be sent is tried again the next time the app opens.
 */
export function countOnce(name: string, detail = "", day?: string) {
  if (!metricsAvailable) return;
  const told = read();
  const mark = day ?? "once";
  if (told.off || told.sent[name] === mark || trying.has(name + mark)) return;
  trying.add(name + mark);
  void send(name, detail).then((ok) => {
    if (ok)
      write((next) => {
        next.sent[name] = mark;
      });
  });
}
