import { progressLimits } from "./progress.ts";

export type PlanDraft = {
  dream: string;
  goals: {
    title: string;
    step: string;
    milestone?: string;
    criterion?: string;
  }[];
};
export type Suggestion =
  | { kind: "plan"; plan: PlanDraft }
  | { kind: "step"; step: string }
  | { kind: "question"; question: string; ideas: string[] };

export function validText(value: unknown, limit = 500): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= limit
  );
}

export function parseSuggestion(value: unknown): Suggestion {
  if (typeof value === "object" && value !== null && "kind" in value) {
    if (value.kind === "step" && "step" in value && validText(value.step))
      return { kind: "step", step: value.step.trim() };
    if (
      value.kind === "question" &&
      "question" in value &&
      validText(value.question) &&
      "ideas" in value &&
      Array.isArray(value.ideas) &&
      value.ideas.length <= 4 &&
      value.ideas.every((idea) => validText(idea))
    )
      return {
        kind: "question",
        question: value.question.trim(),
        ideas: value.ideas.map((idea) => idea.trim()),
      };
    if (value.kind === "plan" && "plan" in value) {
      const plan = value.plan as Partial<PlanDraft> | null;
      if (
        plan &&
        validText(plan.dream) &&
        Array.isArray(plan.goals) &&
        plan.goals.length >= 1 &&
        plan.goals.length <= 3 &&
        plan.goals.every(
          (goal) =>
            goal &&
            validText(goal.title) &&
            validText(goal.step) &&
            (goal.milestone === undefined || validText(goal.milestone)) &&
            (goal.criterion === undefined ||
              validText(goal.criterion, progressLimits.criterion)),
        )
      )
        return {
          kind: "plan",
          plan: {
            dream: plan.dream.trim(),
            goals: plan.goals.map(({ title, step, milestone, criterion }) => ({
              title: title.trim(),
              step: step.trim(),
              ...(milestone ? { milestone: milestone.trim() } : {}),
              ...(criterion ? { criterion: criterion.trim() } : {}),
            })),
          },
        };
    }
  }
  throw new Error("Resposta de IA inválida.");
}
