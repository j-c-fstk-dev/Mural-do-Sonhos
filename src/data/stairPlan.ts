import { addDream, allDreams } from "./dreams";
import { localDate, now, rowBase, type Goal, type Workspace } from "./model";

// The guide that builds a plan step by step, without AI, as a staircase:
// the dream is the top, bigger goals and small goals are the landings, and
// steps are the stairs. Everything it writes is the regular plan, so the
// person can change it later in Metas e passos.

export type Dream = ReturnType<typeof allDreams>[number];

/** How many of each the guide asks for, so it never feels like too much. */
export const STAIR_LIMIT = 3;

export const stages = [
  { title: "Começo", level: null },
  { title: "Meu sonho", level: 3 },
  { title: "Por que eu quero", level: 3 },
  { title: "Metas maiores", level: 2 },
  { title: "Metas pequenas", level: 1 },
  { title: "Passos", level: 0 },
  { title: "Se algo atrapalhar", level: 0 },
  { title: "Quando começar", level: 0 },
  { title: "Pronto!", level: null },
] as const;
export const LAST_STAGE = stages.length - 1;

/** Removes a starter the person may have typed again, and capitalizes. */
export function cleanSentence(value: string, starters: string[] = []) {
  let text = value.trim().replace(/\s+/g, " ");
  for (const starter of starters) {
    const pattern = new RegExp(
      `^${starter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s,:.…-]*`,
      "i",
    );
    text = text.replace(pattern, "");
  }
  text = text.replace(/[.…]+$/, "").trim();
  return text ? text[0].toLocaleUpperCase("pt-BR") + text.slice(1) : "";
}

export function bigGoals(data: Workspace, dream: Dream) {
  return data.goals.filter(
    (goal) =>
      goal.dream_id === dream.id &&
      !goal.parent_goal_id &&
      goal.id !== dream.maintenance_goal_id,
  );
}

export function smallGoals(data: Workspace, goalId: string) {
  return data.goals.filter((goal) => goal.parent_goal_id === goalId);
}

export function pendingSteps(data: Workspace, goalId: string) {
  return data.tasks.filter(
    (task) => task.goal_id === goalId && task.status === "pending",
  );
}

/** The bigger goal to break down: the one chosen, or the first not reached. */
export function chosenBigGoal(
  data: Workspace,
  dream: Dream,
  goalId?: string,
): Goal | undefined {
  const goals = bigGoals(data, dream);
  return (
    goals.find((goal) => goal.id === goalId) ??
    goals.find((goal) => !goal.reached_at) ??
    goals[0]
  );
}

/** A bigger goal still waiting to be broken down, other than this one. */
export function emptyBigGoal(data: Workspace, dream: Dream, exceptId?: string) {
  return bigGoals(data, dream).find(
    (goal) =>
      goal.id !== exceptId &&
      !goal.reached_at &&
      !smallGoals(data, goal.id).length &&
      !pendingSteps(data, goal.id).length,
  );
}

/** Where steps go: the first small goal not reached, or the bigger goal. */
export function stepGoal(
  data: Workspace,
  bigGoal: Goal,
  goalId?: string,
): Goal {
  const small = smallGoals(data, bigGoal.id);
  return (
    small.find((goal) => goal.id === goalId) ??
    small.find((goal) => !goal.reached_at) ??
    small[0] ??
    bigGoal
  );
}

/** The stage to continue from, worked out from what the plan already has. */
export function resumeStage(data: Workspace, dream: Dream | undefined) {
  if (!dream?.description) return 1;
  if (!dream.feelings.length && !dream.why) return 2;
  const big = chosenBigGoal(data, dream);
  if (!big) return 3;
  const target = stepGoal(data, big);
  if (!smallGoals(data, big.id).length && !pendingSteps(data, big.id).length)
    return 4;
  const steps = pendingSteps(data, target.id);
  if (!steps.length) return 5;
  if (!big.obstacle && !big.alternative) return 6;
  if (!steps.some((task) => task.scheduled_on)) return 7;
  return LAST_STAGE;
}

/** Writes the dream; returns its id. A new dream uses an empty first one. */
export function saveDream(
  data: Workspace,
  dreamId: string | undefined,
  description: string,
) {
  const dream = allDreams(data).find((item) => item.id === dreamId);
  const target = dream ?? addDream(data, description);
  target.description = description;
  target.updated_at = now();
  data.focus_dream_id = target.id;
  return target.id;
}

export function saveWhy(
  data: Workspace,
  dreamId: string,
  feelings: string[],
  why: string,
) {
  const dream = allDreams(data).find((item) => item.id === dreamId);
  if (!dream) throw new Error("Sonho indisponível.");
  dream.feelings = feelings.slice(0, 8);
  dream.why = why.trim().slice(0, 800);
  dream.updated_at = now();
}

export function addStairGoal(
  data: Workspace,
  dreamId: string,
  title: string,
  parentId: string | null = null,
) {
  const goal: Goal = {
    ...rowBase(),
    dream_id: dreamId,
    title,
    target_date: null,
    obstacle: "",
    alternative: "",
    ...(parentId ? { parent_goal_id: parentId } : {}),
  };
  data.goals.push(goal);
  return goal;
}

export function addStairStep(data: Workspace, goalId: string, title: string) {
  data.tasks.push({
    ...rowBase(),
    goal_id: goalId,
    title,
    scheduled_on: null,
    status: "pending",
    completed_at: null,
  });
}

/** A goal can leave the guide only while nothing hangs from it. */
export function canRemoveGoal(data: Workspace, goalId: string) {
  return (
    !data.goals.some((goal) => goal.parent_goal_id === goalId) &&
    !data.tasks.some((task) => task.goal_id === goalId)
  );
}

export function removeStairGoal(data: Workspace, goalId: string) {
  if (!canRemoveGoal(data, goalId))
    throw new Error("Esta meta já tem coisas dentro. Mude em Metas e passos.");
  data.goals = data.goals.filter((goal) => goal.id !== goalId);
  for (const board of [data, ...data.pages])
    for (const card of board.cards)
      if (card.goal_id === goalId) card.goal_id = null;
}

export function removeStairStep(data: Workspace, taskId: string) {
  data.tasks = data.tasks.filter((task) => task.id !== taskId);
  data.events = data.events.filter((event) => event.task_id !== taskId);
}

export function saveObstacle(
  data: Workspace,
  goalId: string,
  obstacle: string,
  alternative: string,
) {
  const goal = data.goals.find((item) => item.id === goalId);
  if (!goal) throw new Error("Meta indisponível.");
  goal.obstacle = obstacle.trim().slice(0, 4000);
  goal.alternative = alternative.trim().slice(0, 4000);
  goal.updated_at = now();
}

/** Days to choose from for the first step: today and the next six. */
export function startDays(today = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today);
    day.setDate(today.getDate() + index);
    const name = day.toLocaleDateString("pt-BR", { weekday: "long" });
    return {
      date: localDate(day),
      label:
        index === 0
          ? "Hoje"
          : index === 1
            ? "Amanhã"
            : name[0].toLocaleUpperCase("pt-BR") + name.slice(1),
    };
  });
}

export function scheduleStep(
  data: Workspace,
  taskId: string,
  date: string | null,
) {
  const task = data.tasks.find((item) => item.id === taskId);
  if (!task) throw new Error("Passo indisponível.");
  task.scheduled_on = date;
  task.updated_at = now();
}
