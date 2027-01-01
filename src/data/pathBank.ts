import { useEffect, useState } from "react";
import { suggest } from "./dreamAi";
import { readStartedDream } from "./startedDream";
import {
  findPaths,
  isSure,
  readPaths,
  readSources,
  type Path,
  type Source,
} from "./paths";

type Bank = { paths: Path[]; sources: Source[] };
let bank: Promise<Bank> | undefined;

/** Loads the bank once, in its own file, only when a dream needs it. */
export function pathBank() {
  bank ??= import("../caminhos/index").then(
    ({ groups, sources }) => ({
      paths: groups.flatMap(readPaths),
      sources: readSources(sources),
    }),
    (error) => {
      // A failed download can be tried again later.
      bank = undefined;
      throw error;
    },
  );
  return bank;
}

export const bankPaths = () => pathBank().then(({ paths }) => paths);

let last: { dream: string; paths: Path[] } | undefined;

/**
 * The ready paths for a dream. When the words are not clear, the AI picks from the
 * list of titles and of who each one is for. Never fails: without a match, the AI writes on its own.
 */
export async function pathsFor(dream: string, finish: string, askAi: boolean) {
  const key = `${dream}\n${finish}`;
  if (last?.dream === key) return last.paths;
  try {
    const { paths } = await pathBank();
    let found = findPaths(paths, dream);
    // The path the person already picked on the sales page comes first.
    const started = readStartedDream();
    const picked =
      started?.dream.trim() === dream.trim()
        ? paths.find((path) => path.id === started.path)
        : undefined;
    if (picked)
      found = [picked, ...found.filter((path) => path !== picked)].slice(0, 3);
    else if (askAi && !isSure(found[0], dream, paths)) {
      // A short wait: the path itself matters more than this choice.
      const late = new Promise<null>((done) => setTimeout(done, 20_000, null));
      const asked = suggest({
        mode: "match",
        dream,
        finish,
        options: paths.map(({ id, title, about }) => ({ id, title, about })),
      }).catch(() => null);
      const answer = await Promise.race([asked, late]);
      if (!answer) return found;
      if (answer.kind === "match")
        found = answer.ids.flatMap((id) =>
          paths.filter((path) => path.id === id),
        );
    }
    if (found.length || askAi) last = { dream: key, paths: found };
    return found;
  } catch {
    return [];
  }
}

/** One path of the bank with its sources, or null while it loads. */
export function usePath(id?: string) {
  const [found, setFound] = useState<{
    path: Path;
    sources: Source[];
  } | null>(null);
  useEffect(() => {
    let live = true;
    if (id)
      pathBank().then(
        ({ paths, sources }) => {
          const path = paths.find((item) => item.id === id);
          if (live && path)
            setFound({
              path,
              sources: sources.filter((source) =>
                path.sources.includes(source.id),
              ),
            });
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, [id]);
  return found?.path.id === id ? found : null;
}
