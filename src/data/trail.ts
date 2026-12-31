import {
  interviewKeys,
  trailLimits,
  type Interview,
  type TrailDraft,
  type TrailStage,
  type TrailStep,
} from "../../supabase/functions/_shared/trail";
import { progressLimits } from "../../supabase/functions/_shared/progress";
import { addDream, allDreams, setGoalReached } from "./dreams";
import {
  isSession,
  localDate,
  markedToday,
  marksOn,
  now,
  rowBase,
  type Goal,
  type Task,
  type Workspace,
} from "./model";

type Dream = ReturnType<typeof allDreams>[number];

/** One stage of the path, with its steps in the order to do them. */
export type Stage = {
  goal: Goal;
  /** From 1, the first stage of the path. */
  number: number;
  /** The bigger goal it belongs to, in older plans. */
  parent?: Goal;
  steps: Task[];
  /** Steps that became sessions: they go on for good and never count. */
  sessions: Task[];
  done: number;
  state: "done" | "now" | "ahead";
};
export type Trail = {
  stages: Stage[];
  /** The first stage still to conquer. */
  stage?: Stage;
  /** What to do now: undefined when the stage has no step left. */
  step?: Task;
  /** Steps done and steps on the whole path. */
  done: number;
  total: number;
  /** Every stage conquered: the dream is next. */
  finished: boolean;
};

/**
 * The path to a dream. Older plans had goals with smaller goals inside: each
 * one without smaller goals is a stage, and a goal that also had its own
 * steps comes after its smaller ones.
 */
export function dreamTrail(data: Workspace, dream: Dream): Trail {
  const goals = data.goals.filter(
    (goal) =>
      goal.dream_id === dream.id && goal.id !== dream.maintenance_goal_id,
  );
  const stepsOf = (goal: Goal) =>
    data.tasks.filter((task) => task.goal_id === goal.id);
  const list: { goal: Goal; parent?: Goal }[] = [];
  for (const goal of goals) {
    if (goal.parent_goal_id) continue;
    const inside = goals.filter((item) => item.parent_goal_id === goal.id);
    list.push(...inside.map((item) => ({ goal: item, parent: goal })));
    if (!inside.length || stepsOf(goal).length) list.push({ goal });
  }
  let found = false;
  const stages = list.map(({ goal, parent }, index): Stage => {
    const all = stepsOf(goal);
    const steps = all.filter((step) => !isSession(step));
    const state = goal.reached_at ? "done" : found ? "ahead" : "now";
    if (state === "now") found = true;
    return {
      goal,
      parent,
      number: index + 1,
      steps,
      sessions: all.filter(isSession),
      done: steps.filter((step) => step.status === "done").length,
      state,
    };
  });
  const stage = stages.find((item) => item.state === "now");
  // A conquered stage leaves no step behind: the ones not done don't count.
  const counted = stages.reduce(
    (sum, item) =>
      sum + (item.state === "done" ? item.done : item.steps.length),
    0,
  );
  return {
    stages,
    stage,
    // A step of several days gives way to the next once today is marked.
    step:
      stage?.steps.find(
        (step) => step.status === "pending" && !markedToday(step),
      ) ?? stage?.steps.find((step) => step.status === "pending"),
    done: stages.reduce((sum, item) => sum + item.done, 0),
    total: counted,
    finished: stages.length > 0 && !stage,
  };
}

/**
 * What to do today. Steps the person marked for a day come first, from any
 * open stage. Then the step of now, unless it was left for another day.
 */
export function todaySteps(trail: Trail, date: string) {
  const due = trail.stages
    .filter((stage) => stage.state !== "done")
    .flatMap((stage) => stage.steps)
    .filter(
      (task) =>
        task.status === "pending" &&
        task.scheduled_on &&
        task.scheduled_on <= date,
    )
    .sort((a, b) => (a.scheduled_on || "").localeCompare(b.scheduled_on || ""));
  const later =
    !due.length && trail.step?.scheduled_on && trail.step.scheduled_on > date
      ? trail.step
      : undefined;
  return { due, later, next: due[0] ?? (later ? undefined : trail.step) };
}

/**
 * Marks a stage as conquered. In older plans, the bigger goal follows when
 * all of its stages are conquered and it has no step of its own left.
 */
export function conquerStage(data: Workspace, goalId: string) {
  setGoalReached(data, goalId, true);
  const parentId = data.goals.find(
    (goal) => goal.id === goalId,
  )?.parent_goal_id;
  if (
    parentId &&
    data.goals.every(
      (goal) => goal.parent_goal_id !== parentId || goal.reached_at,
    ) &&
    !data.tasks.some((task) => task.goal_id === parentId)
  )
    setGoalReached(data, parentId, true);
}

function newStage(data: Workspace, dreamId: string, stage: TrailStage) {
  const goal: Goal = {
    ...rowBase(),
    dream_id: dreamId,
    stage: true,
    title: stage.title,
    success_criterion: stage.criterion.slice(0, progressLimits.criterion),
    checks: stage.checks,
    target_date: null,
    obstacle: "",
    alternative: "",
  };
  data.goals.push(goal);
  addSteps(data, goal.id, stage.steps);
  return goal;
}

/** Puts a new stage at the end of the path. */
export function addStage(
  data: Workspace,
  dreamId: string,
  stage: Partial<TrailStage> & { title: string },
) {
  if (data.goals.length >= 100)
    throw new Error("O limite de etapas foi atingido.");
  return newStage(data, dreamId, {
    criterion: "",
    checks: [],
    steps: [],
    ...stage,
  });
}

/** Puts new steps at the end of a stage. */
export function addSteps(
  data: Workspace,
  goalId: string,
  steps: (Partial<TrailStep> & { title: string })[],
) {
  if (!data.goals.some((goal) => goal.id === goalId))
    throw new Error("Etapa indisponível.");
  for (const step of steps)
    data.tasks.push({
      ...rowBase(),
      goal_id: goalId,
      title: step.title,
      scheduled_on: null,
      status: "pending",
      completed_at: null,
      ...(step.how?.length ? { how: step.how } : {}),
      ...(step.tip ? { tip: step.tip } : {}),
      ...(step.minutes ? { minutes: step.minutes } : {}),
      ...(step.days ? { days: step.days } : {}),
      ...(step.weekdays ? { weekdays: step.weekdays } : {}),
    });
}

/** Stages with nothing done yet: a new path can take their place. */
export function untouchedStages(data: Workspace, dreamId: string) {
  const dream = allDreams(data).find((item) => item.id === dreamId);
  if (!dream) return [];
  return dreamTrail(data, dream).stages.filter(
    ({ goal, done, steps, sessions }) =>
      !goal.reached_at &&
      !done &&
      ![...steps, ...sessions].some((step) => step.day_checks?.length) &&
      !goal.routine_cycles?.length,
  );
}

/** Takes stages out of the plan. Photos linked to them stay in the mural. */
export function removeStages(data: Workspace, ids: string[]) {
  const gone = new Set(ids);
  // The bigger goal of an older plan goes when nothing is left inside it.
  for (const goal of data.goals)
    if (
      !gone.has(goal.id) &&
      data.goals.some(
        (item) => item.parent_goal_id === goal.id && gone.has(item.id),
      ) &&
      data.goals.every(
        (item) => item.parent_goal_id !== goal.id || gone.has(item.id),
      ) &&
      !goal.reached_at &&
      !goal.routine_cycles?.length &&
      !data.tasks.some((task) => task.goal_id === goal.id)
    )
      gone.add(goal.id);
  for (const goal of data.goals)
    if (goal.parent_goal_id && gone.has(goal.parent_goal_id)) gone.add(goal.id);
  const tasks = new Set(
    data.tasks.filter((task) => gone.has(task.goal_id)).map((task) => task.id),
  );
  data.goals = data.goals.filter((goal) => !gone.has(goal.id));
  data.tasks = data.tasks.filter((task) => !tasks.has(task.id));
  data.events = data.events.filter((event) => !tasks.has(event.task_id));
  for (const dream of allDreams(data))
    if (dream.maintenance_goal_id && gone.has(dream.maintenance_goal_id))
      dream.maintenance_goal_id = null;
  for (const card of [data, ...data.pages].flatMap((board) => board.cards))
    if (card.goal_id && gone.has(card.goal_id)) {
      card.goal_id = null;
      card.updated_at = now();
    }
}

/** Moves a stage or a step one place, among its neighbours on the path. */
export function moveStep(data: Workspace, taskId: string, by: -1 | 1) {
  const task = data.tasks.find((item) => item.id === taskId);
  if (!task) return;
  const around = data.tasks.filter(
    (item) => item.goal_id === task.goal_id && !isSession(item),
  );
  const other = around[around.indexOf(task) + by];
  if (!other) return;
  const [a, b] = [data.tasks.indexOf(task), data.tasks.indexOf(other)];
  [data.tasks[a], data.tasks[b]] = [other, task];
}

/** Saves the whole path, with what the person told in the interview. */
export function saveTrail(
  data: Workspace,
  draft: TrailDraft,
  told: {
    dreamId?: string;
    interview?: Interview;
    commitment?: { obstacle: string; plan_b: string };
    /** Take out the stages of the old plan with nothing done yet. */
    replace?: boolean;
  },
) {
  const found = told.dreamId
    ? allDreams(data).find((dream) => dream.id === told.dreamId)
    : addDream(data, draft.dream);
  if (!found || found.archived) throw new Error("Escolha um sonho ativo.");
  const dreamId = found.id;
  if (told.replace)
    removeStages(
      data,
      untouchedStages(data, dreamId).map(({ goal }) => goal.id),
    );
  if (data.goals.length + draft.stages.length > 100)
    throw new Error("O limite de etapas foi atingido.");
  const dream = allDreams(data).find((item) => item.id === dreamId)!;
  const known = (value?: string) =>
    value && value !== UNKNOWN ? value : undefined;
  Object.assign(dream, {
    description: draft.dream,
    achieved_at: null,
    available_time: known(told.interview?.time) ?? dream.available_time,
    why: known(told.interview?.why) ?? dream.why,
    finish: known(told.interview?.finish) ?? dream.finish,
    commitment: told.commitment
      ? { made_at: now(), ...told.commitment }
      : dream.commitment,
    updated_at: now(),
  });
  data.focus_dream_id = dreamId;
  data.profile.journey_completed = true;
  delete data.ai_journeys[told.dreamId ?? "new"];
  for (const stage of draft.stages) newStage(data, dreamId, stage);
  return dreamId;
}

/** The answer kept when the person doesn't know. */
export const UNKNOWN = "Ainda não sei";

export function readInterview(answers: string[]) {
  return Object.fromEntries(
    interviewKeys.map((key, index) => [key, answers[index]?.trim() || UNKNOWN]),
  ) as Interview;
}

/** Finished steps as lines for the AI: the day and what the person told. */
export function doneLines(steps: Task[]) {
  return steps
    .filter((step) => step.status === "done")
    .slice(-20)
    .map((step) =>
      `${step.title.slice(0, trailLimits.title)}${step.completed_at ? ` (${localDate(new Date(step.completed_at))})` : ""}${step.outcome ? ` · Como foi: ${step.outcome}` : ""}`.slice(
        0,
        700,
      ),
    );
}

const weekNames = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** "Todo dia", "Seg, qua e sex", with the time when there is one. */
export function sessionText({ weekdays = [], time, minutes }: Task) {
  const list = weekdays.map((day) => weekNames[day]).join(", ");
  const text =
    weekdays.length === 7
      ? "Todo dia"
      : `${list.charAt(0).toUpperCase()}${list.slice(1)}`.replace(
          /, ([^,]*)$/,
          " e $1",
        );
  return [text, time, minutes && timeText(minutes)].filter(Boolean).join(" · ");
}

/** This week, from Sunday, as the days of one session. */
export function sessionWeek(task: Task, today: string) {
  const start = new Date(`${today}T12:00:00`);
  start.setDate(start.getDate() - start.getDay());
  return weekNames.map((name, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const day = localDate(date);
    return {
      day,
      name: date.toLocaleDateString("pt-BR", { weekday: "long" }),
      letter: name.charAt(0).toUpperCase(),
      planned: !!task.weekdays?.includes(index),
      done: marksOn(task, day),
    };
  });
}

/** What the button that marks a step says. */
export function doLabel(step: Task) {
  if (isSession(step)) return markedToday(step) ? "Feito hoje" : "Já fiz hoje";
  if (!step.days) return "Já fiz";
  const count = step.day_checks?.length ?? 0;
  return markedToday(step)
    ? `Hoje já foi: ${count} de ${step.days}`
    : `Já fiz hoje: dia ${count + 1} de ${step.days}`;
}

/** "15 minutos", "15 minutos por dia, 7 dias". */
export function stepTime({ minutes, days }: Pick<Task, "minutes" | "days">) {
  const time = minutes ? timeText(minutes) : "";
  if (!days) return time;
  return time ? `${time} por dia, ${days} dias` : `${days} dias`;
}

/** "5 minutos", "1 h", "1 h 30 min". */
export function timeText(minutes: number) {
  if (minutes < 60) return minutes === 1 ? "1 minuto" : `${minutes} minutos`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}
