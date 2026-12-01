import { makeId, localDate, type Goal, type RoutineCycle } from "./model";

export type RoutinePlan = Pick<RoutineCycle, "title" | "minutes" | "days">;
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
