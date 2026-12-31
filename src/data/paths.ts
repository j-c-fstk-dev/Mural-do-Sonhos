// The bank of ready paths (src/caminhos): reading the files and finding the
// ones closest to a dream. The texts themselves load only when needed.
import type {
  TrailDraft,
  TrailStage,
  TrailStep,
} from "../../supabase/functions/_shared/trail";

export type Source = { id: string; kind: string; name: string; url: string };
export type Path = {
  id: string;
  group: string;
  title: string;
  /** Who it is for, in one line: the AI picks a path by it. */
  about: string;
  /** What people write when they want this. */
  search: string[];
  sources: string[];
  /** A warning that is always shown as written, never by the AI. */
  care: string;
  stages: TrailStage[];
};

const split = (line: string, mark: string) =>
  line.split(mark).map((part) => part.trim());

export function readSources(text: string): Source[] {
  return text
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => {
      const [id, kind, name, url = ""] = split(line, "|");
      return { id, kind, name, url };
    });
}

function readStep(line: string): TrailStep {
  const [title, time, how = "", tip = ""] = split(line, "|");
  // "10" is a step done in one go; "10 x7", ten minutes on seven days.
  const [minutes, days] = split(time, "x").map(Number);
  return {
    title,
    minutes,
    how: split(how, " / ").filter(Boolean),
    tip,
    ...(days ? { days } : {}),
  };
}

/** Reads one file of the bank: a group of paths. */
export function readPaths(text: string): Path[] {
  const paths: Path[] = [];
  let group = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const path = paths.at(-1);
    if (line.startsWith("#")) group ||= line.slice(1).trim();
    else if (line.startsWith("= ")) {
      const [id, title] = split(line.slice(2), "|");
      paths.push({
        id,
        group,
        title,
        about: "",
        search: [],
        sources: [],
        care: "",
        stages: [],
      });
    } else if (!path) continue;
    else if (line.startsWith("serve:")) path.about = line.slice(6).trim();
    else if (line.startsWith("busca:"))
      path.search = split(line.slice(6), ",").filter(Boolean);
    else if (line.startsWith("fontes:"))
      path.sources = split(line.slice(7), ",");
    else if (line.startsWith("cuidado:")) path.care = line.slice(8).trim();
    else if (line.startsWith("+ ")) {
      const [title, criterion, ...checks] = split(line.slice(2), "|");
      path.stages.push({ title, criterion, checks, steps: [] });
    } else if (line.startsWith("- "))
      path.stages.at(-1)?.steps.push(readStep(line.slice(2)));
  }
  return paths;
}

const small = new Set(
  "a o as os um uma uns umas de da do das dos em no na nos nas e ou que com por para pra pro ao aos me meu minha meus minhas eu ser ter quero queria gostaria sonho muito mais se seu sua".split(
    " ",
  ),
);
const wordsOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !small.has(word))
    .map((word) => (word.length > 3 ? word.replace(/s$/, "") : word));

/** The same word, or two forms of it (emagrecer, emagreci). */
function alike(a: string, b: string) {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  if (short < 6) return false;
  const size = Math.max(5, short - 2);
  return a.slice(0, size) === b.slice(0, size);
}

/**
 * The paths that fit what the person wrote, best first, at most three. A
 * phrase counts when all its words are there; rare words weigh more.
 */
export function findPaths(paths: Path[], dream: string): Path[] {
  const told = wordsOf(dream);
  const phrases = paths.map((path) =>
    [...path.search, path.title].map(wordsOf).filter((words) => words.length),
  );
  const weight = (word: string) =>
    Math.log(
      1 +
        paths.length /
          phrases.filter((list) => list.some((words) => words.includes(word)))
            .length,
    );
  const scored = paths
    .map((path, index) => {
      const scores = phrases[index]
        .map((words) =>
          words.reduce((sum, word) => {
            if (told.includes(word)) return sum + weight(word);
            // Another form of the word is a little less certain.
            return told.some((other) => alike(word, other))
              ? sum + weight(word) * 0.8
              : -Infinity;
          }, 0),
        )
        .filter((score) => score > 0)
        .sort((a, b) => b - a);
      // Other phrases that also fit break ties.
      const others = scores.slice(1).reduce((sum, score) => sum + score, 0);
      return { path, score: (scores[0] ?? 0) + Math.min(others * 0.1, 1) };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored
    .filter((item) => item.score >= scored[0].score * 0.6)
    .slice(0, 3)
    .map((item) => item.path);
}

// Words that say little about what the dream is: "abrir" fits a hundred.
const loose = new Set(
  wordsOf(
    "abrir aprender começar comecei conseguir criar fazer ganhar montar trabalhar vender viver dia ano mes casa novo nova bem melhor",
  ),
);

/**
 * Whether the path is clearly the one for the dream. Only phrases that fit
 * whole count, and they must cover more than half of what the person wrote:
 * one word they share ("festa") does not decide. Neither does a path when a
 * word of the dream is the very subject of another one.
 */
export function isSure(
  path: Path | undefined,
  dream: string,
  paths: Path[] = [],
) {
  if (!path) return false;
  const has = (words: string[], word: string) =>
    words.some((other) => alike(word, other));
  const told = wordsOf(dream).filter((word) => !/^[0-9]+$/.test(word));
  const telling = told.filter((word) => !loose.has(word));
  const words = telling.length ? telling : told;
  const phrases = (item: Path) =>
    [...item.search, item.title]
      .map(wordsOf)
      .filter((list) => list.length && list.every((word) => has(told, word)));
  const known = phrases(path).flat();
  const left = words.filter((word) => !has(known, word));
  const elsewhere = paths.some(
    (item) =>
      item !== path &&
      phrases(item).some((list) => list.length === 1 && has(left, list[0])),
  );
  return left.length * 2 < words.length && !elsewhere;
}

/** A ready path as the person's draft, exactly as it is in the bank. */
export const pathDraft = (path: Path, dream: string): TrailDraft => ({
  dream: dream.trim().slice(0, 500) || path.title,
  base: path.id,
  stages: structuredClone(path.stages),
});
