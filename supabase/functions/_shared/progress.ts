export const progressLimits = {
  criterion: 500,
  outcome: 400,
  task: 160,
  list: 15,
};

export interface StepContext {
  criterion: string;
  outcome: string;
  done: string[];
  pending: string[];
  observations?: { task: string; outcome: string }[];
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
  "para com sem por uma um das dos nos nas que isso tudo voce seu sua antes depois durante pela pelo nessa nesta nessa nesse ultima ultimo proxima proximo".split(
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

const ordinalStages = [
  "primeir[ao]", "segund[ao]", "terceir[ao]", "quart[ao]", "quint[ao]",
  "sext[ao]", "setim[ao]", "oitav[ao]", "non[ao]", "decim[ao]",
];

function actionStage(title: string) {
  const normalized = taskKey(title);
  if (!/\b(?:comec|inici|fac|fazer|execut|realiz|trabalh|conclu|continu)\p{L}*/u.test(normalized))
    return null;
  const stages = new Set<number>();
  for (const [index, ordinal] of ordinalStages.entries()) {
    if (new RegExp(`\\b(?:${ordinal} (?:parte|etapa)|(?:parte|etapa) ${index + 1})\\b`).test(normalized))
      stages.add(index + 1);
  }
  return stages.size === 1 ? [...stages][0] : null;
}

export function repeatsCompletedStage(suggestion: string, completed: string[]) {
  const stage = actionStage(suggestion);
  return stage !== null && completed.some((title) => actionStage(title) === stage);
}

export function parseStepContext(value: unknown): StepContext | null {
  if (!value || typeof value !== "object") return null;
  const { criterion, outcome, done, pending, observations } =
    value as Partial<StepContext>;
  const validList = (list: unknown): list is string[] =>
    Array.isArray(list) &&
    list.length <= progressLimits.list &&
    list.every(
      (title) =>
        typeof title === "string" && title.length <= progressLimits.task,
    );
  if (
    typeof criterion !== "string" ||
    criterion.length > progressLimits.criterion ||
    typeof outcome !== "string" ||
    outcome.length > progressLimits.outcome ||
    !validList(done) ||
    !validList(pending)
  )
    return null;
  if (
    observations !== undefined &&
    (!Array.isArray(observations) ||
      observations.length > 5 ||
      observations.some(
        (entry) =>
          !entry ||
          typeof entry.task !== "string" ||
          entry.task.length > progressLimits.task ||
          typeof entry.outcome !== "string" ||
          entry.outcome.length > progressLimits.outcome,
      ))
  )
    return null;
  return {
    criterion,
    outcome,
    done,
    pending,
    ...(observations ? { observations } : {}),
  };
}
