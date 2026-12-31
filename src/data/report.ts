import { isSession, localDate, type Workspace } from "./model";

/** One thing that happened, split for display; text is the line for the AI. */
export type ReportEntry = {
  day: string;
  /** For the order inside a day: the moment, or the day for sessions. */
  at: string;
  label: string;
  title: string;
  goal?: string;
  detail?: string;
  text: string;
};

export function reportContext(
  data: Workspace,
  dreamId: string,
  start: string,
  end: string,
) {
  const goals = data.goals.filter((goal) => goal.dream_id === dreamId);
  const byId = new Map(goals.map((goal) => [goal.id, goal]));
  const inPeriod = (day: string) => day >= start && day <= end;
  const entries: ReportEntry[] = [];
  for (const task of data.tasks) {
    const goal = byId.get(task.goal_id);
    if (!goal) continue;
    // The days of a longer step; its last one is the step itself.
    (task.day_checks ?? []).forEach((at, index) => {
      const day = localDate(new Date(at));
      const last = task.days === index + 1;
      const label = task.days
        ? `Dia ${index + 1} de ${task.days}`
        : "Sessão feita";
      if (!last && inPeriod(day))
        entries.push({
          day,
          at,
          label,
          title: task.title,
          goal: goal.title,
          text: `${label} em “${goal.title}”: ${task.title}`,
        });
    });
    if (task.status !== "done" || !task.completed_at) continue;
    const day = localDate(new Date(task.completed_at));
    if (inPeriod(day))
      entries.push({
        day,
        at: task.completed_at,
        label: "Passo feito",
        title: task.title,
        goal: goal.title,
        detail: task.outcome || undefined,
        text: `Passo feito em “${goal.title}”: ${task.title}${task.outcome ? ` · Como foi: ${task.outcome}` : ""}`,
      });
  }
  for (const goal of goals) {
    const day = goal.reached_at && localDate(new Date(goal.reached_at));
    if (day && inPeriod(day))
      entries.push({
        day,
        at: goal.reached_at!,
        label: "Etapa conquistada",
        title: goal.title,
        text: `Etapa conquistada: ${goal.title}`,
      });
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
          at: record.day,
          label: `Sessão ${status} · ${record.minutes} min`,
          title: cycle.title,
          goal: goal.title,
          detail: record.note || undefined,
          text: `Sessão “${cycle.title}” da etapa “${goal.title}”: ${status} (${record.minutes} min)${record.note ? ` · ${record.note}` : ""}`,
        });
      }
    }
  }
  return {
    entries: entries.sort(
      (a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at),
    ),
    goals: goals.map((goal) => {
      const parent = goal.parent_goal_id && byId.get(goal.parent_goal_id);
      const pending = data.tasks.find(
        (task) =>
          task.goal_id === goal.id &&
          task.status === "pending" &&
          !isSession(task),
      );
      return `${parent ? `${parent.title} → ` : ""}${goal.title} (${goal.reached_at ? "alcançada" : "em aberto"})${goal.success_criterion ? ` · Critério: ${goal.success_criterion}` : ""}${pending && !goal.reached_at ? ` · Passo pendente: ${pending.title}` : ""}`;
    }),
  };
}
