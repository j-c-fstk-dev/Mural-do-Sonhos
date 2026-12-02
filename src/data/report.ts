import { localDate, type Workspace } from "./model";

export function reportContext(
  data: Workspace,
  dreamId: string,
  start: string,
  end: string,
) {
  const goals = data.goals.filter((goal) => goal.dream_id === dreamId);
  const byId = new Map(goals.map((goal) => [goal.id, goal]));
  const inPeriod = (day: string) => day >= start && day <= end;
  const entries = [];
  for (const task of data.tasks) {
    const goal = byId.get(task.goal_id);
    if (!goal || task.status !== "done" || !task.completed_at) continue;
    const day = localDate(new Date(task.completed_at));
    if (inPeriod(day))
      entries.push({
        day,
        text: `Passo feito em “${goal.title}”: ${task.title}${task.outcome ? ` · Como foi: ${task.outcome}` : ""}`,
      });
  }
  for (const goal of goals) {
    const day = goal.reached_at && localDate(new Date(goal.reached_at));
    if (day && inPeriod(day))
      entries.push({ day, text: `Meta alcançada: ${goal.title}` });
    for (const cycle of goal.routine_cycles ?? []) {
      for (const record of cycle.records) {
        if (!inPeriod(record.day)) continue;
        const status =
          record.status === "done"
            ? "feita"
            : record.status === "partial"
              ? "parcial"
              : "não feita";
        entries.push({
          day: record.day,
          text: `Sessão “${cycle.title}” da meta “${goal.title}”: ${status} (${record.minutes} min)${record.note ? ` · ${record.note}` : ""}`,
        });
      }
    }
  }
  return {
    entries: entries.sort((a, b) => b.day.localeCompare(a.day)),
    goals: goals.map((goal) => {
      const parent = goal.parent_goal_id && byId.get(goal.parent_goal_id);
      const pending = data.tasks.find(
        (task) => task.goal_id === goal.id && task.status === "pending",
      );
      return `${parent ? `${parent.title} → ` : ""}${goal.title} (${goal.reached_at ? "alcançada" : "em aberto"})${goal.success_criterion ? ` · Critério: ${goal.success_criterion}` : ""}${pending && !goal.reached_at ? ` · Passo pendente: ${pending.title}` : ""}`;
    }),
  };
}
