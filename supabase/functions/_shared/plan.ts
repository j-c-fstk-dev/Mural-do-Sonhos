import { progressLimits } from "./progress.ts";
import {
  readStage,
  readSteps,
  readTrail,
  type TrailDraft,
  type TrailStage,
  type TrailStep,
} from "./trail.ts";

export type PlanDraft = {
  dream: string;
  goals: {
    title: string;
    step: string;
    milestone?: string;
    criterion?: string;
  }[];
};
export type Report = { wins: string; challenges: string; next: string };
/** A recurring activity: what to do, for how long and how often. */
export type RoutineDraft = {
  title: string;
  minutes: number;
  perWeek: number;
  reason: string;
};
export type Suggestion =
  | { kind: "trail"; trail: TrailDraft }
  | { kind: "match"; ids: string[] }
  | { kind: "stage"; stage: TrailStage }
  | { kind: "steps"; steps: TrailStep[] }
  | { kind: "report"; report: Report }
  | { kind: "routine"; routine: RoutineDraft }
  | { kind: "plan"; plan: PlanDraft }
  | { kind: "step"; step: string; criterion?: string }
  | { kind: "reached"; reason: string }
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
    if (value.kind === "trail" && "trail" in value) {
      const trail = readTrail(value.trail);
      if (trail) return { kind: "trail", trail };
    }
    if (value.kind === "match" && "ids" in value && Array.isArray(value.ids))
      return {
        kind: "match",
        ids: value.ids.filter((id) => validText(id, 40)).slice(0, 2),
      };
    if (value.kind === "stage" && "stage" in value) {
      const stage = readStage(value.stage);
      if (stage) return { kind: "stage", stage };
    }
    if (value.kind === "steps" && "steps" in value) {
      const steps = readSteps(value.steps);
      if (steps.length) return { kind: "steps", steps };
    }
    if (value.kind === "report" && "report" in value) {
      const report = value.report as Partial<Report> | null;
      if (
        report &&
        validText(report.wins, 1200) &&
        validText(report.challenges, 1200) &&
        validText(report.next, 1200)
      )
        return {
          kind: "report",
          report: {
            wins: report.wins.trim(),
            challenges: report.challenges.trim(),
            next: report.next.trim(),
          },
        };
    }
    if (value.kind === "routine" && "routine" in value) {
      const routine = value.routine as Record<string, unknown> | null;
      const minutes = Number(routine?.minutes);
      const perWeek = Number(routine?.per_week ?? routine?.perWeek);
      if (
        routine &&
        validText(routine.title, 160) &&
        validText(routine.reason, 400) &&
        Number.isInteger(minutes) &&
        minutes >= 5 &&
        minutes <= 180 &&
        Number.isInteger(perWeek) &&
        perWeek >= 1 &&
        perWeek <= 7
      )
        return {
          kind: "routine",
          routine: {
            title: String(routine.title).trim(),
            minutes,
            perWeek,
            reason: String(routine.reason).trim(),
          },
        };
    }
    if (value.kind === "step" && "step" in value && validText(value.step))
      return {
        kind: "step",
        step: value.step.trim(),
        // Goal suggestions also bring how to know the goal was reached.
        ...("criterion" in value &&
        validText(value.criterion, progressLimits.criterion)
          ? { criterion: value.criterion.trim() }
          : {}),
      };
    if (
      value.kind === "reached" &&
      "reason" in value &&
      validText(value.reason, 600)
    )
      return { kind: "reached", reason: value.reason.trim() };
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
