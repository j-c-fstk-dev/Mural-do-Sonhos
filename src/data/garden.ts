import { localDate, type Workspace } from "./model";
import type { Store } from "./useWorkspace";

export type GardenPlant = NonNullable<Workspace["garden"]["plant"]>;
export type GardenPot = NonNullable<Workspace["garden"]["pot"]>;
export type GardenDecor = Workspace["garden"]["hidden_decor"][number];

export const plants: Record<GardenPlant, { name: string; note: string }> = {
  girassol: { name: "Girassol", note: "Sempre virado para a luz." },
  lavanda: { name: "Lavanda", note: "Calma e perfume no caminho." },
  margarida: { name: "Margarida", note: "Simples e cheia de alegria." },
  cacto: { name: "Cacto", note: "Forte, cresce no seu tempo." },
  rosa: { name: "Rosa", note: "Cuidado que vira flor." },
  tulipa: { name: "Tulipa", note: "Começo novo a cada estação." },
  morango: { name: "Morango", note: "Baixinho e cheio de frutos." },
};

/** Decorations for the garden, each the prize of a conquest. */
export const decor: Record<GardenDecor, { name: string; unlock: string }> = {
  regador: { name: "Regador", unlock: "step-5" },
  sapinho: { name: "Sapinho", unlock: "small-1" },
  gnomo: { name: "Gnomo", unlock: "checkin-7" },
  cogumelos: { name: "Cogumelos", unlock: "step-15" },
  plaquinha: { name: "Plaquinha com uma palavra", unlock: "big-1" },
  banquinho: { name: "Banquinho", unlock: "small-3" },
  "casinha-abelhas": { name: "Casinha de abelhas", unlock: "checkin-30" },
};

export const pots: Record<GardenPot, { name: string; unlock?: string }> = {
  terracota: { name: "Terracota" },
  azul: { name: "Azul" },
  branco: { name: "Branco" },
  listrado: { name: "Listrado", unlock: "checkin-7" },
  dourado: { name: "Dourado", unlock: "dream-1" },
};

/** What the person has done, counted for the garden. */
export type GardenCounts = {
  steps: number;
  smallGoals: number;
  bigGoals: number;
  dreams: number;
  days: number;
};

type Unlock = {
  id: string;
  title: string;
  /** What it brings to the garden. */
  gift: string;
  /** How to reach it, while it is still locked. */
  hint: string;
  reached: (counts: GardenCounts) => boolean;
  progress: (counts: GardenCounts) => [number, number];
  /** It brings seeds to plant. */
  newPlant?: boolean;
};

// In the order they usually come. The first five make the plant grow.
export const unlocks: Unlock[] = [
  {
    id: "step-1",
    title: "Primeiro broto",
    gift: "A semente brotou com o seu primeiro passo.",
    hint: "Faça o seu primeiro passo.",
    reached: (c) => c.steps >= 1,
    progress: (c) => [Math.min(c.steps, 1), 1],
  },
  {
    id: "step-5",
    title: "Cinco passos",
    gift: "Cinco passos! Sua planta ganhou folhas novas, e você ganhou um regador.",
    hint: "Faça 5 passos.",
    reached: (c) => c.steps >= 5,
    progress: (c) => [Math.min(c.steps, 5), 5],
  },
  {
    id: "small-1",
    title: "Primeira etapa",
    gift: "Você concluiu uma etapa. Um sapinho veio morar no seu jardim.",
    hint: "Conclua uma etapa.",
    reached: (c) => c.smallGoals >= 1,
    progress: (c) => [Math.min(c.smallGoals, 1), 1],
  },
  {
    id: "step-15",
    title: "Quinze passos",
    gift: "Quinze passos! Apareceu um botão de flor e nasceram cogumelos.",
    hint: "Faça 15 passos.",
    reached: (c) => c.steps >= 15,
    progress: (c) => [Math.min(c.steps, 15), 15],
  },
  {
    id: "big-1",
    title: "Canteiro",
    gift: "Duas etapas conquistadas! O vaso virou canteiro, com uma plaquinha para a sua palavra e 2 sementes para plantar.",
    hint: "Conquiste 2 etapas do caminho.",
    reached: (c) => c.bigGoals >= 1,
    progress: (c) =>
      c.bigGoals >= 1 ? [2, 2] : [Math.min(c.smallGoals, 1), 2],
    newPlant: true,
  },
  {
    id: "checkin-7",
    title: "Regadora fiel",
    gift: "Sete dias cuidando do seu sonho. Você ganhou um gnomo, o vaso Listrado e uma semente.",
    hint: "Cuide do seu jardim em 7 dias diferentes.",
    reached: (c) => c.days >= 7,
    progress: (c) => [Math.min(c.days, 7), 7],
    newPlant: true,
  },
  {
    id: "small-3",
    title: "Três etapas",
    gift: "Três etapas! Cada uma te deu uma semente, e agora tem um banquinho para descansar.",
    hint: "Conclua 3 etapas.",
    reached: (c) => c.smallGoals >= 3,
    progress: (c) => [Math.min(c.smallGoals, 3), 3],
    newPlant: true,
  },
  {
    id: "checkin-30",
    title: "Borboletas",
    gift: "Trinta dias de cuidado. Chegaram as borboletas e uma casinha de abelhas.",
    hint: "Cuide do seu jardim em 30 dias diferentes.",
    reached: (c) => c.days >= 30,
    progress: (c) => [Math.min(c.days, 30), 30],
  },
  {
    id: "dream-1",
    title: "Jardim dos sonhos",
    gift: "Você realizou um sonho! Sua planta floriu e o canteiro virou um jardim com 9 lugares, o vaso Dourado e 3 sementes novas.",
    hint: "Realize um sonho.",
    reached: (c) => c.dreams >= 1,
    progress: (c) => [Math.min(c.dreams, 1), 1],
    newPlant: true,
  },
];
const growth = ["step-1", "step-5", "small-1", "step-15", "big-1"];
export const stageNames = [
  "Semente",
  "Broto",
  "Mudinha",
  "Planta",
  "Com botão",
  "Florida",
];

/**
 * Care points: every plant grows with the points made since it was planted.
 * A step, a diary day and a day watered are 1, a stage 3, and the bigger goal
 * of an older plan 5.
 */
export const pointsTable = { step: 1, diary: 1, water: 1, small: 3, big: 5 };
/** The points a plant needs for each stage after the seed. */
export const stagePoints = [2, 5, 9, 14, 20];

export function carePoints(data: Workspace, from: string, today = localDate()) {
  const counts = (day: string) => day >= from && day <= today;
  const dayOf = (iso: string) => localDate(new Date(iso));
  let points = 0;
  for (const task of data.tasks)
    if (task.days || task.weekdays) {
      // Each day a longer step was cared for is worth one step.
      for (const day of new Set((task.day_checks ?? []).map(dayOf)))
        if (counts(day)) points += pointsTable.step;
    } else if (task.status === "done" && task.completed_at)
      if (counts(dayOf(task.completed_at))) points += pointsTable.step;
  for (const entry of data.diary)
    if (counts(entry.day)) points += pointsTable.diary;
  for (const day of new Set(data.garden.checkins))
    if (counts(day)) points += pointsTable.water;
  for (const goal of data.goals)
    if (goal.reached_at && counts(dayOf(goal.reached_at)))
      points +=
        goal.stage || goal.parent_goal_id ? pointsTable.small : pointsTable.big;
  return points;
}

export function pointsStage(points: number) {
  return stagePoints.filter((needed) => points >= needed).length;
}

/** Seeds earned: by small and big goals, dreams and each 7 days of care. */
export function seedsEarned(counts: GardenCounts) {
  return (
    counts.smallGoals +
    Math.floor(counts.days / 7) +
    2 * counts.bigGoals +
    3 * counts.dreams
  );
}

/**
 * The places to plant are the garden's nine, 0 to 8, from the back row to
 * the front one. The bed's four are four of them, left to right, so nothing
 * moves when the bed turns into the garden.
 */
export const bedPlaces = [6, 7, 8, 4];
/** The order older plants, with no place of their own, take. */
const fillOrder = [6, 7, 8, 4, 3, 5, 0, 1, 2];
export type Level = "vaso" | "canteiro" | "jardim";

/** The places open on each level: none in the pot, 4 in the bed, 9 after. */
export function levelPlaces(level: Level) {
  return level === "vaso" ? [] : level === "canteiro" ? bedPlaces : fillOrder;
}

/** Places to plant seeds: none in the pot, 4 in the bed, 9 in the garden. */
export function bedSlots(level: Level) {
  return levelPlaces(level).length;
}

/** Every plant with its place: older ones take the next free place. */
export function placeBeds<T extends { slot: number | null }>(beds: T[]) {
  const taken = new Set(
    beds.map((bed) => bed.slot).filter((slot) => slot !== null),
  );
  const free = fillOrder.filter((slot) => !taken.has(slot));
  return beds.map((bed) => ({
    ...bed,
    slot: bed.slot ?? free.shift() ?? 0,
  }));
}

/** Words ready for the little sign. */
export const signWords = [
  "Gratidão",
  "Coragem",
  "Fé",
  "Calma",
  "Esperança",
  "Foco",
  "Amor",
  "Vai dar certo",
];
export const signMaxLength = 12;

/** The word on the little sign: the one chosen, or the first ready one. */
export function gardenSign(data: Workspace) {
  return data.garden.sign?.trim() || signWords[0];
}

/** Days the person cared for the garden: check-ins, steps and diary. */
export function careDays(data: Workspace) {
  const days = new Set(data.garden.checkins);
  for (const task of data.tasks) {
    if (task.status === "done" && task.completed_at)
      days.add(localDate(new Date(task.completed_at)));
    for (const at of task.day_checks ?? []) days.add(localDate(new Date(at)));
  }
  for (const entry of data.diary) days.add(entry.day);
  return days;
}

export function gardenCounts(data: Workspace): GardenCounts {
  const dreams = [data.dream, ...data.other_dreams];
  const stages = data.goals.filter(
    (goal) => goal.stage && goal.reached_at,
  ).length;
  return {
    steps: data.tasks.filter((task) => task.status === "done").length,
    smallGoals:
      stages +
      data.goals.filter((goal) => goal.parent_goal_id && goal.reached_at)
        .length,
    // Every two stages of the path are worth one bigger goal of older plans.
    bigGoals:
      Math.floor(stages / 2) +
      data.goals.filter(
        (goal) => !goal.stage && !goal.parent_goal_id && goal.reached_at,
      ).length,
    dreams: dreams.filter((dream) => dream.achieved_at).length,
    days: careDays(data).size,
  };
}

function daysBetween(from: string, to: string) {
  const start = new Date(`${from}T12:00:00`).getTime();
  const end = new Date(`${to}T12:00:00`).getTime();
  return Math.round((end - start) / 86_400_000);
}

export type Health = "viva" | "sede" | "murcha" | "seca";
export const healthText: Record<Health, string> = {
  viva: "Viçosa e feliz",
  sede: "Com um pouco de sede",
  murcha: "Murchando",
  seca: "Seca, precisando de cuidado",
};

/** Everything the screens need to draw and explain the garden. */
export function gardenState(data: Workspace, today = localDate()) {
  const counts = gardenCounts(data);
  const reached = unlocks.filter((unlock) => unlock.reached(counts));
  const reachedIds = new Set(reached.map((unlock) => unlock.id));
  // A dream come true makes the plant flower, whatever came before.
  const plantedOn = data.garden.planted_on ?? today;
  const points = carePoints(data, plantedOn, today);
  // The first plant grows with conquests and with points, whichever is
  // ahead; a dream come true makes it flower.
  const stage = reachedIds.has("dream-1")
    ? growth.length
    : Math.max(
        growth.filter((id) => reachedIds.has(id)).length,
        pointsStage(points),
      );
  // Every other plant starts as a seed and grows with its own points.
  const beds = placeBeds(data.garden.beds).map((bed) => {
    const bedPoints = carePoints(data, bed.planted_on ?? plantedOn, today);
    return { ...bed, points: bedPoints, stage: pointsStage(bedPoints) };
  });
  const days = [...careDays(data)].filter((day) => day <= today).sort();
  const last = days.at(-1) ?? data.garden.planted_on ?? today;
  const away = Math.max(0, daysBetween(last, today));
  const health: Health =
    away <= 1 ? "viva" : away === 2 ? "sede" : away <= 4 ? "murcha" : "seca";
  const level = reachedIds.has("dream-1")
    ? "jardim"
    : reachedIds.has("big-1")
      ? "canteiro"
      : "vaso";
  const next = unlocks.find((unlock) => !reachedIds.has(unlock.id));
  const used = data.garden.seeds_used ?? data.garden.beds.length;
  const seeds = Math.max(0, seedsEarned(counts) - used);
  const taken = new Set(beds.map((bed) => bed.slot));
  const openPlaces = levelPlaces(level).filter((slot) => !taken.has(slot));
  const freeSlots = openPlaces.length;
  // A full ground: a seed can take the place of a plant there.
  const swapPlaces =
    seeds > 0 && !freeSlots
      ? levelPlaces(level).filter((slot) => taken.has(slot))
      : [];
  return {
    counts,
    reached,
    reachedIds,
    stage,
    health,
    away,
    level: level as Level,
    next,
    caredToday: days.at(-1) === today,
    /** Conquests reached and not yet celebrated. */
    fresh: reached.filter((unlock) => !data.garden.seen.includes(unlock.id)),
    points,
    /** The other plants, each with its own points and stage. */
    beds,
    /** Seeds earned and not planted yet. */
    seeds,
    freeSlots,
    /** The places free to plant now, in the order they fill. */
    openPlaces,
    /** Seeds that can be planted now: there is a free place. */
    plantsToChoose: Math.min(seeds, freeSlots),
    /** With the ground full, the places whose plant a seed can replace. */
    swapPlaces,
    pots: (Object.keys(pots) as GardenPot[]).filter(
      (pot) => !pots[pot].unlock || reachedIds.has(pots[pot].unlock!),
    ),
    butterflies: reachedIds.has("checkin-30"),
    /** Decorations earned, in the order they come. */
    decorEarned: (Object.keys(decor) as GardenDecor[]).filter((item) =>
      reachedIds.has(decor[item].unlock),
    ),
    /** Decorations in the garden now. */
    decor: (Object.keys(decor) as GardenDecor[]).filter(
      (item) =>
        reachedIds.has(decor[item].unlock) &&
        !data.garden.hidden_decor.includes(item),
    ),
  };
}

/** Counts in a row the days cared for, up to today. */
export function careStreak(data: Workspace, today = localDate()) {
  const days = careDays(data);
  let streak = 0;
  const day = new Date(`${today}T12:00:00`);
  if (!days.has(today)) day.setDate(day.getDate() - 1);
  while (days.has(localDate(day))) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

export function waterGarden(store: Store, today = localDate()) {
  return store.mutate((data) => {
    if (!data.garden.checkins.includes(today))
      data.garden.checkins = [...data.garden.checkins, today].slice(-800);
  });
}

/** Plants the first plant: what was already reached is not celebrated again. */
export function plantGarden(
  store: Store,
  plant: GardenPlant,
  pot: GardenPot,
  today = localDate(),
) {
  return store.mutate((data) => {
    const state = gardenState(data, today);
    data.garden.plant = plant;
    data.garden.pot = pot;
    data.garden.planted_on = today;
    data.garden.seen = state.reached.map((unlock) => unlock.id);
    if (!data.garden.checkins.includes(today))
      data.garden.checkins = [...data.garden.checkins, today].slice(-800);
  });
}

/**
 * Plants a seed, if one was earned: in the place chosen, or the next free
 * one. With the ground full, the seed takes the place of the plant in the
 * place chosen, which leaves the garden.
 */
export function plantSeed(
  data: Workspace,
  plant: GardenPlant,
  today = localDate(),
  slot?: number,
) {
  const state = gardenState(data, today);
  const swap = !state.plantsToChoose;
  if (swap && (slot === undefined || !state.swapPlaces.includes(slot)))
    return false;
  const place = swap
    ? slot!
    : slot !== undefined && state.openPlaces.includes(slot)
      ? slot
      : state.openPlaces[0];
  const used = data.garden.seeds_used ?? data.garden.beds.length;
  const seed = {
    plant,
    pot: data.garden.pot ?? "terracota",
    planted_on: today,
    slot: place,
  };
  // Older plants get their place written down, so none of them moves.
  const beds = state.beds.map((bed) => ({
    plant: bed.plant,
    pot: bed.pot,
    planted_on: bed.planted_on,
    slot: bed.slot,
  }));
  data.garden.beds = swap
    ? beds.map((bed) => (bed.slot === place ? seed : bed))
    : [...beds, seed].slice(0, 9);
  data.garden.seeds_used = used + 1;
  return true;
}
