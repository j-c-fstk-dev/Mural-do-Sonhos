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
}

export function taskKey(title: string) {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function parseStepContext(value: unknown): StepContext | null {
  if (!value || typeof value !== "object") return null;
  const { criterion, outcome, done, pending } = value as Partial<StepContext>;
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
  return { criterion, outcome, done, pending };
}
