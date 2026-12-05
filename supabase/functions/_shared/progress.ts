export const progressLimits = {
  criterion: 500,
  outcome: 400,
  task: 160,
  list: 15,
};

/** A finished task with the evidence the person left: the date and a note. */
export interface DoneTask {
  task: string;
  /** Local date the task was marked as done (YYYY-MM-DD). */
  on?: string;
  /** What the person wrote in "Como foi?". */
  outcome?: string;
}

export interface StepContext {
  criterion: string;
  /** Note about the task that was just finished. */
  outcome: string;
  /** Local date the task that was just finished was marked as done. */
  completedOn?: string;
  /** Other finished tasks of this goal, newest first. */
  done: DoneTask[];
  pending: string[];
}

export function taskKey(title: string) {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// A conservative lexical check catches light rewrites without blocking
// different actions that happen to refer to the same activity.
const filler = new Set(
  "para com sem por uma um das dos nos nas que isso tudo voce seu sua antes depois durante pela pelo nessa nesta nesse ultima ultimo proxima proximo hoje amanha".split(
    " ",
  ),
);

export function tasksAreSimilar(first: string, second: string) {
  const a = taskKey(first);
  const b = taskKey(second);
  if (!a || !b) return false;
  if (a === b) return true;
  const words = (value: string) =>
    new Set(
      value.split(" ").filter((word) => word.length >= 3 && !filler.has(word)),
    );
  const left = words(a);
  const right = words(b);
  const shared = [...left].filter((word) => right.has(word)).length;
  return (
    shared >= 5 &&
    shared / Math.min(left.size, right.size) >= 0.85 &&
    shared / Math.max(left.size, right.size) >= 0.65
  );
}

/**
 * A bigger goal that only restates the dream: the same words, the dream with
 * a few words added ("... em seis meses") or almost all of its words.
 */
export function restatesDream(goal: string, dream: string) {
  const a = taskKey(goal);
  const b = taskKey(dream);
  if (!a || !b) return false;
  if (a === b || a.startsWith(`${b} `) || b.includes(a)) return true;
  const words = (value: string) =>
    new Set(
      value.split(" ").filter((word) => word.length >= 3 && !filler.has(word)),
    );
  const left = words(a);
  const right = words(b);
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared >= 2 && shared / left.size >= 0.8 && shared / right.size >= 0.8;
}

export type StepType = "preparar" | "fazer" | "registrar" | "conferir";

// Tasks that only write down or check what happened. Two of them in a row
// make no progress: the second one should be a question or the next action.
// A verb such as "escrever" or "marcar" only counts when the task is about
// notes or results, so "escrever o primeiro capítulo" stays an action.
const recordVerb = /^(?:anot|registr|escrev|marc|preench)/u;
const reviewVerb =
  /^(?:confer|verific|compar|revis|avali|cont(?:ar|e|a)\b|analis)/u;
const alwaysBookkeeping = /^(?:anot|confer)/u;
const logWords =
  /\b(?:papel|caderno|planilha|diario|registros?|anotac\p{L}*|quant[ao]s?|se (?:conseguiu|consegui|cumpriu)|resultados?|como foi|progresso|criterio)\b/u;

export function bookkeepingType(title: string): StepType | null {
  const words = taskKey(title);
  const record = recordVerb.test(words);
  const review = reviewVerb.test(words);
  if (!record && !review) return null;
  if (!alwaysBookkeeping.test(words) && !logWords.test(words)) return null;
  return record ? "registrar" : "conferir";
}

const ordinalStages = [
  "primeir[ao]",
  "segund[ao]",
  "terceir[ao]",
  "quart[ao]",
  "quint[ao]",
  "sext[ao]",
  "setim[ao]",
  "oitav[ao]",
  "non[ao]",
  "decim[ao]",
];

function actionStage(title: string) {
  const normalized = taskKey(title);
  if (
    !/\b(?:comec|inici|fac|fazer|execut|realiz|trabalh|conclu|continu)\p{L}*/u.test(
      normalized,
    )
  )
    return null;
  const stages = new Set<number>();
  for (const [index, ordinal] of ordinalStages.entries()) {
    if (
      new RegExp(
        `\\b(?:${ordinal} (?:parte|etapa)|(?:parte|etapa) ${index + 1})\\b`,
      ).test(normalized)
    )
      stages.add(index + 1);
  }
  return stages.size === 1 ? [...stages][0] : null;
}

export function repeatsCompletedStage(suggestion: string, completed: string[]) {
  const stage = actionStage(suggestion);
  return (
    stage !== null && completed.some((title) => actionStage(title) === stage)
  );
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

/** Distinct days with a finished task, the one just finished included. */
export function daysWithProgress(context: StepContext) {
  const days = new Set(
    [context.completedOn, ...context.done.map((entry) => entry.on)].filter(
      (day): day is string => !!day,
    ),
  );
  return days.size;
}

// Accepts the current shape and the older one (done as titles plus a separate
// observations list), so an app that was not reloaded keeps working.
export function parseStepContext(value: unknown): StepContext | null {
  if (!value || typeof value !== "object") return null;
  const { criterion, outcome, completedOn, done, pending, observations } =
    value as Record<string, unknown>;
  const title = (entry: unknown): entry is string =>
    typeof entry === "string" && entry.length <= progressLimits.task;
  const note = (entry: unknown): entry is string =>
    typeof entry === "string" && entry.length <= progressLimits.outcome;
  const day = (entry: unknown): entry is string =>
    typeof entry === "string" && datePattern.test(entry);
  if (
    typeof criterion !== "string" ||
    criterion.length > progressLimits.criterion ||
    !note(outcome) ||
    (completedOn !== undefined && !day(completedOn)) ||
    !Array.isArray(done) ||
    done.length > progressLimits.list ||
    !Array.isArray(pending) ||
    pending.length > progressLimits.list ||
    !pending.every(title)
  )
    return null;
  const parsedDone: DoneTask[] = [];
  for (const entry of done) {
    if (title(entry)) {
      parsedDone.push({ task: entry });
      continue;
    }
    if (!entry || typeof entry !== "object") return null;
    const { task, on, outcome: result } = entry as Record<string, unknown>;
    if (
      !title(task) ||
      (on !== undefined && !day(on)) ||
      (result !== undefined && !note(result))
    )
      return null;
    // Explicit type checks, because the Supabase editor does not narrow
    // these values from the test above.
    const item: DoneTask = { task: task as string };
    if (typeof on === "string") item.on = on;
    if (typeof result === "string" && result.trim())
      item.outcome = result.trim();
    parsedDone.push(item);
  }
  if (observations !== undefined) {
    if (!Array.isArray(observations) || observations.length > 5) return null;
    for (const entry of observations) {
      const { task, outcome: result } = (entry ?? {}) as Record<
        string,
        unknown
      >;
      if (typeof task !== "string" || typeof result !== "string") return null;
      if (!title(task) || !note(result)) return null;
      const match = parsedDone.find((item) => item.task === task);
      if (match && !match.outcome && result.trim())
        match.outcome = result.trim();
    }
  }
  return {
    criterion: criterion as string,
    outcome: (outcome as string).trim(),
    ...(typeof completedOn === "string" ? { completedOn } : {}),
    done: parsedDone,
    pending: pending as string[],
  };
}
