import { useEffect, useState } from "react";
import { accessClient } from "./access";
import { bankPaths } from "./pathBank";
import {
  keepStartedDream,
  pathByMark,
  readStartedDream,
  type StartedDream,
} from "./startedDream";

const REFUSED = "mural:started-dream:refused";
function refused() {
  try {
    return localStorage.getItem(REFUSED) ?? "";
  } catch {
    return "";
  }
}

/**
 * The dream the person tried before buying: from this browser, with their own
 * words, or from the purchase, in any other device. Only looked for while
 * `wanted`: someone who has not started a dream here.
 */
export function useStartedDream(wanted: boolean) {
  const [started, setStarted] = useState<StartedDream | null>(readStartedDream);
  const [mark, setMark] = useState("");
  const missing = wanted && !started;
  useEffect(() => {
    if (!missing || !accessClient) return;
    let live = true;
    void (async () => {
      const { data } = await accessClient.rpc("mural_started_path");
      if (!live || typeof data !== "string" || data === refused()) return;
      const path = pathByMark(await bankPaths(), data);
      if (!live || !path) return;
      setMark(data);
      setStarted({ dream: path.title, path: path.id });
    })().catch(() => {
      // Offline: the usual start is there.
    });
    return () => {
      live = false;
    };
  }, [missing]);
  return {
    started: wanted ? started : null,
    /** "Quero outro sonho": it is not offered again. */
    refuse() {
      keepStartedDream(null);
      setStarted(null);
      try {
        if (mark) localStorage.setItem(REFUSED, mark);
      } catch {
        // It may be offered again next time.
      }
    },
  };
}
