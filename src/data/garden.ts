import { localDate, type Workspace } from "./model";
import type { Store } from "./useWorkspace";

export type GardenPlant = NonNullable<Workspace["garden"]["plant"]>;
export type GardenPot = NonNullable<Workspace["garden"]["pot"]>;

export const plants: Record<GardenPlant, { name: string; note: string }> = {
  girassol: { name: "Girassol", note: "Sempre virado para a luz." },
  lavanda: { name: "Lavanda", note: "Calma e perfume no caminho." },
  margarida: { name: "Margarida", note: "Simples e cheia de alegria." },
  cacto: { name: "Cacto", note: "Forte, cresce no seu tempo." },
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
  /** It brings a new plant to choose. */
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
    title: "Mudinha",
    gift: "Cinco passos! Sua planta ganhou folhas novas.",
    hint: "Faça 5 passos.",
    reached: (c) => c.steps >= 5,
    progress: (c) => [Math.min(c.steps, 5), 5],
  },
  {
    id: "small-1",
    title: "Folhas fortes",
    gift: "Você alcançou uma meta pequena. A planta ficou mais forte.",
    hint: "Alcance uma meta pequena.",
    reached: (c) => c.smallGoals >= 1,
    progress: (c) => [Math.min(c.smallGoals, 1), 1],
  },
  {
    id: "step-15",
    title: "Botão de flor",
    gift: "Quinze passos! Apareceu um botão de flor.",
    hint: "Faça 15 passos.",
    reached: (c) => c.steps >= 15,
    progress: (c) => [Math.min(c.steps, 15), 15],
  },
  {
    id: "big-1",
    title: "Primeira flor e um canteiro",
    gift: "Você alcançou uma meta grande! Sua planta floriu e o vaso virou canteiro: escolha uma planta nova.",
    hint: "Alcance uma meta grande.",
    reached: (c) => c.bigGoals >= 1,
    progress: (c) => [Math.min(c.bigGoals, 1), 1],
    newPlant: true,
  },
  {
    id: "checkin-7",
    title: "Regadora fiel",
    gift: "Sete dias cuidando do seu sonho. Você ganhou o vaso Listrado.",
    hint: "Cuide do seu jardim em 7 dias diferentes.",
    reached: (c) => c.days >= 7,
    progress: (c) => [Math.min(c.days, 7), 7],
  },
  {
    id: "small-3",
    title: "Canteiro cheio",
    gift: "Três metas pequenas! Mais uma planta chega ao canteiro.",
    hint: "Alcance 3 metas pequenas.",
    reached: (c) => c.smallGoals >= 3,
    progress: (c) => [Math.min(c.smallGoals, 3), 3],
    newPlant: true,
  },
  {
    id: "checkin-30",
    title: "Borboletas",
    gift: "Trinta dias de cuidado. As borboletas chegaram ao seu jardim.",
    hint: "Cuide do seu jardim em 30 dias diferentes.",
    reached: (c) => c.days >= 30,
    progress: (c) => [Math.min(c.days, 30), 30],
  },
  {
    id: "dream-1",
    title: "Jardim dos sonhos",
    gift: "Você realizou um sonho! Sua planta floriu e o canteiro virou um jardim, com o vaso Dourado e uma planta nova.",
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

/** Days the person cared for the garden: check-ins, steps and diary. */
export function careDays(data: Workspace) {
  const days = new Set(data.garden.checkins);
  for (const task of data.tasks)
    if (task.status === "done" && task.completed_at)
      days.add(localDate(new Date(task.completed_at)));
  for (const entry of data.diary) days.add(entry.day);
  return days;
}

export function gardenCounts(data: Workspace): GardenCounts {
  const dreams = [data.dream, ...data.other_dreams];
  return {
    steps: data.tasks.filter((task) => task.status === "done").length,
    smallGoals: data.goals.filter(
      (goal) => goal.parent_goal_id && goal.reached_at,
    ).length,
    bigGoals: data.goals.filter(
      (goal) => !goal.parent_goal_id && goal.reached_at,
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
  const stage = reachedIds.has("dream-1")
    ? growth.length
    : growth.filter((id) => reachedIds.has(id)).length;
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
  const plantSlots = reached.filter((unlock) => unlock.newPlant).length;
  return {
    counts,
    reached,
    reachedIds,
    stage,
    health,
    away,
    level: level as "vaso" | "canteiro" | "jardim",
    next,
    caredToday: days.at(-1) === today,
    /** Conquests reached and not yet celebrated. */
    fresh: reached.filter((unlock) => !data.garden.seen.includes(unlock.id)),
    /** Plants waiting to be chosen, from conquests. */
    plantsToChoose: Math.max(0, plantSlots - data.garden.beds.length),
    pots: (Object.keys(pots) as GardenPot[]).filter(
      (pot) => !pots[pot].unlock || reachedIds.has(pots[pot].unlock!),
    ),
    butterflies: reachedIds.has("checkin-30"),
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
