import {
  progressLimits,
  tasksAreSimilar,
  type StepContext,
} from "../../supabase/functions/_shared/progress";
import type { Goal, Task } from "./model";

export function stepContext(
  goal: Goal,
  tasks: Task[],
  completedId: string,
  outcome: string,
): StepContext {
  const related = tasks.filter((task) => task.goal_id === goal.id);
  const titles = (items: Task[]) =>
    items
      .slice(0, progressLimits.list)
      .map((task) => task.title.slice(0, progressLimits.task));
  const done = related
    .filter((task) => task.status === "done" && task.id !== completedId)
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  const observations = done
    .filter((task) => task.outcome?.trim())
    .slice(0, 5)
    .map((task) => ({
      task: task.title.slice(0, progressLimits.task),
      outcome: task.outcome!.trim(),
    }));
  return {
    ...(observations.length ? { observations } : {}),
    criterion: goal.success_criterion ?? "",
    outcome: outcome.trim(),
    done: titles(done),
    pending: titles(related.filter((task) => task.status === "pending")),
  };
}

export function isDuplicateTask(title: string, goalId: string, tasks: Task[]) {
  return tasks.some(
    (task) => task.goal_id === goalId && tasksAreSimilar(title, task.title),
  );
}
