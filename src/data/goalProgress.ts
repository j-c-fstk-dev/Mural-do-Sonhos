import {
  progressLimits,
  tasksAreSimilar,
  type StepContext,
} from "../../supabase/functions/_shared/progress";
import { localDate, type Goal, type Task } from "./model";

const dayOf = (task: Task) =>
  task.completed_at ? localDate(new Date(task.completed_at)) : undefined;

/**
 * What the AI needs to judge progress: each finished task with the day it was
 * done and what the person wrote in "Como foi?".
 */
export function stepContext(
  goal: Goal,
  tasks: Task[],
  completedId: string,
  outcome: string,
): StepContext {
  const related = tasks.filter((task) => task.goal_id === goal.id);
  const title = (task: Task) => task.title.slice(0, progressLimits.task);
  const completed = related.find((task) => task.id === completedId);
  const completedOn = completed && dayOf(completed);
  const done = related
    .filter((task) => task.status === "done" && task.id !== completedId)
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))
    .slice(0, progressLimits.list)
    .map((task) => {
      const on = dayOf(task);
      const note = task.outcome?.trim().slice(0, progressLimits.outcome);
      return {
        task: title(task),
        ...(on ? { on } : {}),
        ...(note ? { outcome: note } : {}),
      };
    });
  return {
    criterion: goal.success_criterion ?? "",
    outcome: outcome.trim().slice(0, progressLimits.outcome),
    ...(completedOn ? { completedOn } : {}),
    done,
    pending: related
      .filter((task) => task.status === "pending")
      .slice(0, progressLimits.list)
      .map(title),
  };
}

export function isDuplicateTask(title: string, goalId: string, tasks: Task[]) {
  return tasks.some(
    (task) => task.goal_id === goalId && tasksAreSimilar(title, task.title),
  );
}

/** Adds the person's answer to the note of the finished task. */
export function withAnswer(outcome: string, question: string, answer: string) {
  const line = `${question.trim()} ${answer.trim()}`;
  const text = outcome.trim() ? `${outcome.trim()}\n${line}` : line;
  return text.slice(-progressLimits.outcome).trim();
}
