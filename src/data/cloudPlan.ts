import { workspaceSchema, type Workspace } from "./model";

// The plan is everything about dreams and the way to them. The mural (pages,
// cards, stickers, photo list) goes along only when the person chooses to
// keep the photos in the cloud too; the photo files go separately.
export type CloudMural = Pick<
  Workspace,
  "cards" | "free_items" | "paper" | "pages" | "gallery" | "patterns"
> &
  Pick<Workspace["profile"], "template" | "layout_chosen">;
export type CloudPlan = {
  /** 2 when the mural is included, so older versions of the app refuse it. */
  version: 1 | 2;
  mural?: CloudMural;
  /** Older copies have no garden nor diary: the device keeps its own. */
  garden?: Workspace["garden"];
  /**
   * The diary. Its photos go to the cloud with the mural's, when the person
   * keeps photos there; otherwise they stay on the device that took them.
   */
  diary?: Workspace["diary"];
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

export function muralOf(data: Workspace): CloudMural {
  return {
    template: data.profile.template,
    layout_chosen: data.profile.layout_chosen,
    cards: data.cards,
    free_items: data.free_items,
    paper: data.paper,
    pages: data.pages,
    gallery: data.gallery,
    patterns: data.patterns,
  };
}

/** The photo files a mural needs: the gallery and the imported patterns. */
export function muralPhotoIds(mural: CloudMural) {
  return [...mural.gallery, ...mural.patterns].map((photo) => photo.id);
}

/** The photos of the days in the diary. */
export function diaryPhotoIds(diary: Workspace["diary"] = []) {
  return diary.flatMap((entry) => (entry.photo_id ? [entry.photo_id] : []));
}

/** Every photo file a copy with photos has: the mural's and the diary's. */
export function planPhotoIds(plan: Pick<CloudPlan, "mural" | "diary">) {
  return plan.mural
    ? [...new Set([...muralPhotoIds(plan.mural), ...diaryPhotoIds(plan.diary)])]
    : [];
}

/** Whether the mural has nothing the person made. */
export function muralIsEmpty(data: Workspace) {
  return (
    !data.gallery.length &&
    !data.patterns.length &&
    [data, ...data.pages].every(
      (board) => !board.cards.length && !board.free_items.length,
    )
  );
}

/** What goes to the cloud: the plan, and the mural when photos go too. */
export function planOf(data: Workspace, withMural = false): CloudPlan {
  return {
    version: withMural ? 2 : 1,
    ...(withMural ? { mural: muralOf(data) } : {}),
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
    garden: data.garden,
    diary: data.diary,
  };
}

/**
 * Puts a plan from the cloud into this device's workspace. A copy with the
 * mural replaces the mural too (its photo files must already be on the
 * device). Otherwise the mural stays, its cards now belong to the plan's
 * dreams and lose links to goals that no longer exist. Throws when the plan
 * is not valid.
 */
export function applyPlan(data: Workspace, value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    ![1, 2].includes((value as { version?: unknown }).version as number) ||
    ((value as CloudPlan).version === 2) !== !!(value as CloudPlan).mural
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
  if (plan.garden) next.garden = plan.garden;
  if (Array.isArray(plan.diary)) {
    // With photos in the cloud, the diary's photos came along. Otherwise a
    // photo is only on the device that took it.
    const photos = new Map(
      data.diary.map((entry) => [entry.id, entry.photo_id]),
    );
    next.diary = plan.diary.map((entry) => ({
      ...entry,
      photo_id: plan.mural
        ? (entry.photo_id ?? null)
        : (photos.get(entry.id) ?? null),
    }));
  }
  if (plan.mural) {
    const { template, layout_chosen, ...boards } = plan.mural;
    Object.assign(next.profile, { template, layout_chosen });
    Object.assign(next, boards);
    if (!next.pages?.some((page) => page.id === next.profile.active_page))
      next.profile.active_page = null;
  }
  // The mural stays. Pages keep their dream when the plan has it, and lose
  // it otherwise; cards keep only goals of their page's dream.
  const dreams = new Set(
    [plan.dream, ...(plan.other_dreams ?? [])].map((dream) => dream?.id),
  );
  const goalDreams = new Map(
    (plan.goals ?? []).map((goal) => [goal.id, goal.dream_id]),
  );
  for (const board of [next, ...next.pages]) {
    if (board.paper.dreamId && !dreams.has(board.paper.dreamId))
      board.paper.dreamId = null;
    const dreamId =
      board.paper.dreamId === undefined ? plan.dream?.id : board.paper.dreamId;
    for (const card of board.cards) {
      card.dream_id = dreamId ?? plan.dream?.id;
      if (card.goal_id && goalDreams.get(card.goal_id) !== dreamId)
        card.goal_id = null;
    }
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
