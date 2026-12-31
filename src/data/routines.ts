import {
  isSession,
  makeId,
  marksOn,
  localDate,
  type Goal,
  type RoutineCycle,
  type Workspace,
} from "./model";
import { allDreams } from "./dreams";

export type RoutinePlan = Pick<RoutineCycle, "title" | "minutes" | "days"> & {
  time?: string | null;
};
export type RoutineRecord = RoutineCycle["records"][number];
export type RoutineReview = NonNullable<RoutineCycle["review"]>;

export function currentRoutine(goal: Goal) {
  return goal.routine_cycles?.at(-1);
}

export function routineProgress(cycle: RoutineCycle) {
  return {
    done: cycle.records.filter((record) => record.status === "done").length,
    total: cycle.days.length,
    registered: cycle.records.length,
  };
}

export function routineCanReview(cycle: RoutineCycle, today: string) {
  return (
    cycle.days.at(-1)! < today || cycle.records.length === cycle.days.length
  );
}

export function scheduleRoutine(
  goal: Goal,
  plan: RoutinePlan,
  expectedId?: string,
  review?: RoutineReview,
  today = localDate(),
) {
  const cycle = currentRoutine(goal);
  if (cycle?.id !== expectedId)
    throw new Error("A rotina mudou. Abra novamente para continuar.");
  if (plan.days.some((day) => day < today && !cycle?.days.includes(day)))
    throw new Error("Escolha o dia de hoje ou uma data futura.");
  if (cycle && review) {
    if (!routineCanReview(cycle, today))
      throw new Error("Ainda há sessões para registrar.");
    if (plan.days.some((day) => day <= cycle.days.at(-1)!))
      throw new Error("Escolha dias depois do fim do período anterior.");
    cycle.review = review;
  } else if (cycle) {
    if (cycle.records.some(({ day }) => !plan.days.includes(day)))
      throw new Error("Mantenha as datas que já têm registro.");
    const previousEnd = goal.routine_cycles?.at(-2)?.days.at(-1);
    if (previousEnd && plan.days.some((day) => day <= previousEnd))
      throw new Error("Escolha dias depois do fim do período anterior.");
    Object.assign(cycle, plan);
    return;
  }
  (goal.routine_cycles ??= []).push({
    ...plan,
    time: plan.time ?? null,
    id: makeId(),
    records: [],
    review: null,
  });
}

export function recordRoutine(
  goal: Goal,
  cycleId: string,
  record: RoutineRecord,
  today = localDate(),
) {
  const cycle = currentRoutine(goal);
  if (
    cycle?.id !== cycleId ||
    !cycle.days.includes(record.day) ||
    record.day > today
  )
    throw new Error("Este dia ainda não está disponível para registro.");
  if (record.status !== "skipped" && record.minutes < 1)
    throw new Error("Informe quantos minutos você fez.");
  const existing = cycle.records.findIndex((item) => item.day === record.day);
  if (existing < 0) cycle.records.push(record);
  else cycle.records[existing] = record;
}

export function nextRoutineDay(day: string, offset: number) {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return localDate(date);
}

export function nextRoutineDates(cycle: RoutineCycle, today: string) {
  const first = cycle.days[0];
  const last = cycle.days.at(-1)!;
  const daysBetween = (end: string) =>
    (Date.parse(end) - Date.parse(first)) / 86_400_000;
  const weeks = Math.max(
    1,
    Math.floor(daysBetween(last) / 7) + 1,
    Math.ceil(daysBetween(today) / 7),
  );
  const shift = weeks * 7;
  return cycle.days.map((day) => nextRoutineDay(day, shift));
}

/**
 * Spreads sessions evenly over the next weeks, starting today: three a week
 * fall about every two days.
 */
export function spreadRoutineDays(today: string, perWeek: number, weeks = 2) {
  const count = Math.min(31, Math.max(1, Math.round(perWeek)) * weeks);
  const days = Array.from({ length: count }, (_, index) =>
    nextRoutineDay(today, Math.floor((index * 7) / perWeek)),
  );
  return [...new Set(days)];
}

/** What the AI needs to suggest a routine for a goal. */
export function routineRequest(data: Workspace, goal: Goal) {
  const dream = allDreams(data).find((item) => item.id === goal.dream_id);
  const parent = data.goals.find((item) => item.id === goal.parent_goal_id);
  const ids = new Set(
    data.goals
      .filter((item) => item.dream_id === goal.dream_id)
      .map((item) => item.id),
  );
  const done = data.tasks
    .filter(
      (task) =>
        ids.has(task.goal_id) && task.status === "done" && task.completed_at,
    )
    .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!))
    .slice(0, 12)
    .map((task) =>
      `${task.title}${task.outcome ? ` · Como foi: ${task.outcome}` : ""}`.slice(
        0,
        600,
      ),
    );
  return {
    mode: "routine",
    dream: (dream?.description || "Meu sonho").slice(0, 4000),
    goal: (parent ? `${parent.title} → ${goal.title}` : goal.title).slice(
      0,
      4000,
    ),
    criterion: (goal.success_criterion ?? "").slice(0, 800),
    time: (dream?.available_time ?? "").slice(0, 800),
    done,
    keep: !!dream && dream.maintenance_goal_id === goal.id,
  };
}

/** Start times of the sessions still to do, for the reminder before each. */
export function upcomingSessions(data: Workspace, now = new Date()) {
  const starts: string[] = [];
  const reached = new Set(
    data.goals.filter((goal) => goal.reached_at).map((goal) => goal.id),
  );
  for (const goal of data.goals) {
    const cycle = goal.routine_cycles?.at(-1);
    if (!cycle?.time || reached.has(goal.id)) continue;
    for (const day of cycle.days) {
      if (cycle.records.some((record) => record.day === day)) continue;
      const start = new Date(`${day}T${cycle.time}:00`);
      if (start > now) starts.push(start.toISOString());
    }
  }
  // Steps that became sessions, for the next two weeks.
  for (const task of data.tasks) {
    if (!task.time || !isSession(task)) continue;
    for (let offset = 0; offset < 14; offset++) {
      const day = nextRoutineDay(localDate(now), offset);
      const start = new Date(`${day}T${task.time}:00`);
      if (
        start > now &&
        task.weekdays!.includes(start.getDay()) &&
        !marksOn(task, day)
      )
        starts.push(start.toISOString());
    }
  }
  return starts.sort().slice(0, 100);
}
