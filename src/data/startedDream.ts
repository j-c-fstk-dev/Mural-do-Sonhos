// The dream tried on the sales page, to go on with it in the app. The words
// stay in this browser. Only the code of the ready path goes with the
// purchase (Hotmart's "sck"), and comes back to the account that bought.
import type { Path } from "./paths";

export type StartedDream = {
  dream: string;
  /** The ready path picked for it, if any. */
  path?: string;
};
const KEY = "mural:started-dream:v1";
const days = 60;

export function readStartedDream(now = Date.now()): StartedDream | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      !value ||
      typeof value.dream !== "string" ||
      !value.dream.trim() ||
      !(now - value.at < days * 86_400_000)
    )
      return null;
    return {
      dream: value.dream.slice(0, 200),
      ...(typeof value.path === "string" && { path: value.path }),
    };
  } catch {
    return null;
  }
}

export function keepStartedDream(started: StartedDream | null) {
  try {
    if (started)
      localStorage.setItem(KEY, JSON.stringify({ ...started, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage, the path may still come with the purchase.
  }
}

/** The path's id with only letters and digits, which Hotmart keeps as is. */
const plain = (id: string) => id.replace(/[^a-z0-9]/g, "");
/** What goes in the checkout's "sck"; hotmart.ts reads it back. */
export const pathMark = (id: string) => `sonho${plain(id)}`;
export const pathByMark = (paths: Path[], mark: string) =>
  paths.find((path) => plain(path.id) === mark);
