import { workspaceSchema, type Workspace } from "./model";

// The plan is everything about dreams and the way to them. The mural (pages,
// cards, stickers, photos) stays out: it lives on the device and in the
// backup file.
export type CloudPlan = {
  version: 1;
  profile: Pick<
    Workspace["profile"],
    "journey_step" | "journey_completed" | "intention"
  >;
} & Pick<
  Workspace,
  | "dream"
  | "other_dreams"
  | "focus_dream_id"
  | "ai_journeys"
  | "goals"
  | "tasks"
  | "events"
  | "reviews"
>;

export function planOf(data: Workspace): CloudPlan {
  return {
    version: 1,
    profile: {
      journey_step: data.profile.journey_step,
      journey_completed: data.profile.journey_completed,
      intention: data.profile.intention,
    },
    dream: data.dream,
    other_dreams: data.other_dreams,
    focus_dream_id: data.focus_dream_id,
    ai_journeys: data.ai_journeys,
    goals: data.goals,
    tasks: data.tasks,
    events: data.events,
    reviews: data.reviews,
  };
}

/**
 * Puts a plan from the cloud into this device's workspace. The mural stays,
 * its cards now belong to the plan's dream and lose links to goals that no
 * longer exist. Throws when the plan is not valid.
 */
export function applyPlan(data: Workspace, value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    (value as { version?: unknown }).version !== 1
  )
    throw new Error("A cópia da nuvem não é válida.");
  const plan = value as CloudPlan;
  const next = structuredClone(data);
  Object.assign(next.profile, {
    journey_step: plan.profile?.journey_step,
    journey_completed: plan.profile?.journey_completed,
    intention: plan.profile?.intention,
  });
  Object.assign(next, {
    dream: plan.dream,
    other_dreams: plan.other_dreams,
    focus_dream_id: plan.focus_dream_id,
    ai_journeys: plan.ai_journeys,
    goals: plan.goals,
    tasks: plan.tasks,
    events: plan.events,
    reviews: plan.reviews,
  });
  const goals = new Set((plan.goals ?? []).map((goal) => goal.id));
  for (const board of [next, ...next.pages])
    for (const card of board.cards) {
      card.dream_id = plan.dream?.id;
      if (card.goal_id && !goals.has(card.goal_id)) card.goal_id = null;
    }
  const parsed = workspaceSchema.safeParse(next);
  if (!parsed.success) throw new Error("A cópia da nuvem não é válida.");
  Object.assign(data, parsed.data);
}

/** Whether a plan has anything the person wrote. */
export function planIsEmpty(data: Workspace) {
  return (
    !data.dream.description &&
    !data.other_dreams.length &&
    !data.goals.length &&
    !data.reviews.length
  );
}
