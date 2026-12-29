import { now, rowBase, type Paper, type Workspace } from "./model";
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

/** The dream a page of the mural belongs to, or null. */
export function boardDreamId(data: Workspace, paper: Paper) {
  return paper.dreamId === undefined ? data.dream.id : paper.dreamId;
}

/** The dream new cards on this page belong to. */
export function cardDreamId(data: Workspace) {
  return boardDreamId(data, data.paper) ?? data.dream.id;
}

export function boardDream(data: Workspace, paper: Paper) {
  const id = boardDreamId(data, paper);
  return allDreams(data).find((dream) => dream.id === id) ?? null;
}

/** The pages of the mural that belong to a dream: null is the first page. */
export function dreamPages(data: Workspace, dreamId: string) {
  return [
    { id: null, number: 1, paper: data.paper },
    ...data.pages.map((page, index) => ({
      id: page.id as string | null,
      number: index + 2,
      paper: page.paper,
    })),
  ].filter(({ paper }) => boardDreamId(data, paper) === dreamId);
}

/**
 * The pages the person linked to this dream on purpose. A page nobody linked
 * still counts for the first dream inside the mural (its cards and goals),
 * but it doesn't show as linked.
 */
export function linkedDreamPages(data: Workspace, dreamId: string) {
  return dreamPages(data, dreamId).filter(
    ({ paper }) => paper.dreamId === dreamId,
  );
}

/** The page's name: its title, or "Página N" when it has none. */
export function pageName(paper: { title: string }, number: number) {
  return paper.title.trim() || `Página ${number}`;
}

/** Cards on the page linked to goals of another dream. */
export function goalsOutsideDream(
  data: Workspace,
  pageId: string | null,
  dreamId: string | null,
) {
  const board = pageId ? data.pages.find((page) => page.id === pageId) : data;
  if (!board) return [];
  return board.cards.filter((card) => {
    const goal = data.goals.find((item) => item.id === card.goal_id);
    return goal && goal.dream_id !== dreamId;
  });
}

/**
 * Links a page of the mural to a dream, or to none. Cards linked to goals
 * of another dream lose that link.
 */
export function setBoardDream(
  data: Workspace,
  pageId: string | null,
  dreamId: string | null,
) {
  const board = pageId ? data.pages.find((page) => page.id === pageId) : data;
  if (!board) throw new Error("Página indisponível.");
  if (dreamId && !allDreams(data).some((dream) => dream.id === dreamId))
    throw new Error("Sonho indisponível.");
  const outside = new Set(
    goalsOutsideDream(data, pageId, dreamId).map((card) => card.id),
  );
  board.paper.dreamId = dreamId;
  for (const card of board.cards) {
    card.dream_id = dreamId ?? data.dream.id;
    if (outside.has(card.id)) {
      card.goal_id = null;
      card.updated_at = now();
    }
  }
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
    achieved_at: null,
    maintenance_goal_id: null,
    feelings: [],
    why: "",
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
  for (const board of [data, ...data.pages]) {
    // The pages stay, without a dream.
    if (boardDreamId(data, board.paper) === id) board.paper.dreamId = null;
    for (const card of board.cards) {
      if (card.goal_id && goals.has(card.goal_id)) card.goal_id = null;
      if (card.dream_id === id) card.dream_id = data.dream.id;
    }
  }
  delete data.ai_journeys[id];
  if (data.dream.id === id) {
    data.dream.description = "";
    data.dream.archived = false;
    data.dream.available_time = "";
    data.dream.achieved_at = null;
    data.dream.maintenance_goal_id = null;
    data.dream.feelings = [];
    data.dream.why = "";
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

type Dream = ReturnType<typeof allDreams>[number];

function findDream(data: Workspace, id: string) {
  const dream = allDreams(data).find((item) => item.id === id);
  if (!dream) throw new Error("Sonho indisponível.");
  return dream;
}

/** The goal that keeps an achieved dream going, if it still exists. */
export function maintenanceGoal(data: Workspace, dream: Dream) {
  return dream.maintenance_goal_id
    ? data.goals.find((goal) => goal.id === dream.maintenance_goal_id)
    : undefined;
}

/** Bigger goals of a dream, without the goal that keeps it going. */
export function rootGoals(data: Workspace, dream: Dream) {
  return data.goals.filter(
    (goal) =>
      goal.dream_id === dream.id &&
      !goal.parent_goal_id &&
      goal.id !== dream.maintenance_goal_id,
  );
}

/** All bigger goals reached: time to ask if the dream came true. */
export function dreamLooksAchieved(data: Workspace, dream: Dream) {
  const goals = rootGoals(data, dream);
  return (
    !dream.achieved_at &&
    !dream.archived &&
    goals.length > 0 &&
    goals.every((goal) => goal.reached_at)
  );
}

export function setDreamAchieved(
  data: Workspace,
  id: string,
  achieved: boolean,
) {
  const dream = findDream(data, id);
  dream.achieved_at = achieved ? now() : null;
  dream.updated_at = now();
}

/**
 * Creates the goal that keeps an achieved dream happening, with recurring
 * sessions planned on it. Returns the existing one when there is one.
 */
export function keepDreamGoing(data: Workspace, id: string) {
  const dream = findDream(data, id);
  const existing = maintenanceGoal(data, dream);
  if (existing) return existing;
  const goal = {
    ...rowBase(),
    dream_id: dream.id,
    title: `Manter: ${dream.description}`.slice(0, 500),
    success_criterion: "",
    target_date: null,
    obstacle: "",
    alternative: "",
  };
  data.goals.push(goal);
  dream.maintenance_goal_id = goal.id;
  dream.updated_at = now();
  return goal;
}

/**
 * Stops the maintenance routine. The goal is marked as reached, so its
 * sessions stay in the history with the other reached goals.
 */
export function stopKeepingDream(data: Workspace, id: string) {
  const dream = findDream(data, id);
  const goal = maintenanceGoal(data, dream);
  if (goal && !goal.reached_at) {
    goal.reached_at = now();
    goal.updated_at = now();
  }
  dream.maintenance_goal_id = null;
  dream.updated_at = now();
}
