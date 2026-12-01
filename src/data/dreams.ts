import { now, rowBase, type Workspace } from "./model";
import type { PlanDraft } from "../../supabase/functions/_shared/plan";

export function allDreams(data: Workspace) {
  return [data.dream, ...data.other_dreams];
}

export function focusDream(data: Workspace) {
  return (
    allDreams(data).find(
      (dream) => dream.id === data.focus_dream_id && !dream.archived,
    ) ??
    allDreams(data).find((dream) => !dream.archived) ??
    data.dream
  );
}

export function addDream(data: Workspace, description: string) {
  if (
    !data.dream.description &&
    !data.dream.archived &&
    !data.goals.some((goal) => goal.dream_id === data.dream.id)
  ) {
    Object.assign(data.dream, { description, updated_at: now() });
    return data.dream;
  }
  const dream = {
    ...rowBase(),
    description,
    archived: false,
    available_time: "",
  };
  data.other_dreams.push(dream);
  return dream;
}

export function addPlan(
  data: Workspace,
  plan: PlanDraft,
  ideas: string[],
  dreamId?: string,
  time = "",
) {
  const target = dreamId
    ? allDreams(data).find((dream) => dream.id === dreamId)
    : addDream(data, plan.dream);
  if (!target || target.archived) throw new Error("Escolha um sonho ativo.");
  Object.assign(target, { description: plan.dream, updated_at: now() });
  data.focus_dream_id = target.id;
  data.profile.journey_completed = true;
  target.available_time = time;
  delete data.ai_journeys[dreamId ?? "new"];
  for (const entry of plan.goals) {
    const goal = {
      ...rowBase(),
      dream_id: target.id,
      title: entry.title,
      target_date: null,
      obstacle: "",
      alternative: "",
    };
    data.goals.push(goal);
    const milestone = entry.milestone
      ? {
          ...goal,
          ...rowBase(),
          parent_goal_id: goal.id,
          title: entry.milestone,
          success_criterion: entry.criterion,
        }
      : null;
    if (milestone) data.goals.push(milestone);
    if (entry.step)
      data.tasks.push({
        ...rowBase(),
        goal_id: milestone?.id ?? goal.id,
        title: entry.step,
        scheduled_on: null,
        status: "pending",
        completed_at: null,
      });
  }
  for (const idea of new Set(ideas)) {
    if (
      !allDreams(data).some(
        (dream) =>
          dream.description.trim().toLocaleLowerCase("pt-BR") ===
          idea.trim().toLocaleLowerCase("pt-BR"),
      )
    )
      addDream(data, idea);
  }
}

export function removeDream(data: Workspace, id: string) {
  const goals = new Set(
    data.goals.filter((goal) => goal.dream_id === id).map((goal) => goal.id),
  );
  const tasks = new Set(
    data.tasks.filter((task) => goals.has(task.goal_id)).map((task) => task.id),
  );
  data.goals = data.goals.filter((goal) => !goals.has(goal.id));
  data.tasks = data.tasks.filter((task) => !tasks.has(task.id));
  data.events = data.events.filter((event) => !tasks.has(event.task_id));
  data.reviews = data.reviews.filter((review) => review.dream_id !== id);
  for (const { cards } of [data, ...data.pages])
    for (const card of cards)
      if (card.goal_id && goals.has(card.goal_id)) card.goal_id = null;
  delete data.ai_journeys[id];
  if (data.dream.id === id) {
    data.dream.description = "";
    data.dream.archived = false;
    data.dream.available_time = "";
    for (const key of Object.keys(
      data.dream.answers,
    ) as (keyof typeof data.dream.answers)[])
      data.dream.answers[key] = "";
    data.profile.journey_step = 0;
    data.profile.journey_completed = false;
  } else
    data.other_dreams = data.other_dreams.filter((dream) => dream.id !== id);
  if (data.focus_dream_id === id) data.focus_dream_id = null;
}

export function setGoalReached(data: Workspace, id: string, reached: boolean) {
  const goal = data.goals.find((item) => item.id === id);
  if (!goal) throw new Error("Meta indisponível.");
  if (
    reached &&
    data.goals.some((item) => item.parent_goal_id === id && !item.reached_at)
  )
    throw new Error("Confirme primeiro as metas pequenas desta meta.");
  const stamp = now();
  goal.reached_at = reached ? stamp : null;
  goal.updated_at = stamp;
  if (!reached && goal.parent_goal_id) {
    const parent = data.goals.find((item) => item.id === goal.parent_goal_id);
    if (parent?.reached_at) {
      parent.reached_at = null;
      parent.updated_at = stamp;
    }
  }
}
