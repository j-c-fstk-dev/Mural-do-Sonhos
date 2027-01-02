import { progressLimits } from "../../supabase/functions/_shared/progress";
import { trailLimits, type Pace } from "../../supabase/functions/_shared/trail";
import { PORTRAIT_HEIGHT } from "./muralFormat";
import {
  brandPapers,
  DEFAULT_BRAND_PAPER,
  type BrandPaper,
} from "./brandAssets";
import { fonts, shapes, textures } from "./paper";
import { z } from "zod";

const id = z.uuid();
const text = z.string().max(4000);
const timestamp = z.iso.datetime();
const date = z.iso.date();
const routineCycle = z
  .object({
    id,
    title: z.string().trim().min(1).max(160),
    minutes: z.number().int().min(1).max(1440),
    days: z.array(date).min(1).max(31),
    /** Optional start time ("19:30"), for the reminder before a session. */
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .default(null),
    records: z
      .array(
        z.object({
          day: date,
          status: z.enum(["done", "partial", "skipped"]),
          minutes: z.number().int().min(0).max(1440),
          note: z.string().max(400),
        }),
      )
      .max(31),
    review: z
      .object({
        decision: z.enum(["keep", "adjust", "increase"]),
        note: z.string().max(400),
      })
      .nullable(),
  })
  .refine(
    ({ days, records }) =>
      days.every((day, i) => i === 0 || days[i - 1] < day) &&
      new Set(records.map((record) => record.day)).size === records.length &&
      records.every(
        (record) =>
          days.includes(record.day) &&
          (record.status !== "done" || record.minutes > 0) &&
          (record.status !== "skipped" || record.minutes === 0),
      ),
    { message: "Os dias ou registros da rotina são inválidos." },
  );
export type RoutineCycle = z.infer<typeof routineCycle>;
export const answerKeys = [
  "start",
  "wish",
  "scene",
  "feeling",
  "reason",
  "resources",
  "obstacle",
  "time",
  "goal",
  "action",
  "alternative",
] as const;
const answersSchema = z.object(
  Object.fromEntries(
    answerKeys.map((key) => [key, text.default("")]),
  ) as Record<(typeof answerKeys)[number], z.ZodDefault<z.ZodString>>,
);
const base = { id, created_at: timestamp, updated_at: timestamp };
const template = z.enum([
  "scrapbook",
  "clean",
  "polaroid",
  "mosaic",
  "editorial",
  "free",
]);
const font = z.enum(Object.keys(fonts) as (keyof typeof fonts)[]);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const photoFrame = z.enum(["plain", "polaroid", "album", "kraft", "film"]);
export type PhotoFrame = z.infer<typeof photoFrame>;
const fraction = z.number().min(0).max(1);
export const gardenPlant = z.enum([
  "girassol",
  "lavanda",
  "margarida",
  "cacto",
  "rosa",
  "tulipa",
  "morango",
]);
export const gardenDecor = z.enum([
  "regador",
  "sapinho",
  "cogumelos",
  "plaquinha",
  "gnomo",
  "banquinho",
  "casinha-abelhas",
]);
export const gardenPot = z.enum([
  "terracota",
  "azul",
  "branco",
  "listrado",
  "dourado",
]);
/** The part of the photo that shows; the file itself is never cut. */
const photoCut = {
  crop: z
    .object({
      x: fraction,
      y: fraction,
      w: z.number().min(0.01).max(1),
      h: z.number().min(0.01).max(1),
    })
    .refine(({ x, y, w, h }) => x + w <= 1.001 && y + h <= 1.001)
    .optional(),
  shape: z.enum(["rect", "circle", "ellipse", "heart", "star"]).optional(),
};
const freeGeometry = {
  id,
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(PORTRAIT_HEIGHT),
  width: z.number().min(32).max(1000),
  height: z.number().min(16).max(PORTRAIT_HEIGHT).optional(),
  rotation: z.number().min(-180).max(180).default(0),
};
const freeItemSchema = z.discriminatedUnion("kind", [
  z.object({
    ...freeGeometry,
    kind: z.literal("photo"),
    asset_id: id,
    frame: photoFrame.optional(),
    ...photoCut,
    /** Stretching allowed. Off: resizing keeps the photo's proportion. */
    freeAspect: z.boolean().optional(),
  }),
  z.object({
    ...freeGeometry,
    kind: z.literal("text"),
    body: z.string().max(1000),
    font: font.default("serif"),
    fontSize: z.number().min(10).max(120).default(30),
    color: color.default("#493741"),
    backgroundMode: z.enum(["transparent", "filled"]).default("filled"),
    backgroundColor: color.default("#f7e6b9"),
    bold: z.boolean().default(false),
    underline: z.boolean().default(false),
    list: z.enum(["none", "bullet", "numbered"]).default("none"),
    align: z.enum(["left", "center", "right"]).default("left"),
    curve: z.number().min(-100).max(100).default(0),
  }),
  z.object({
    ...freeGeometry,
    kind: z.literal("sticker"),
    sticker: z.string().regex(/^[a-z-]{1,40}$/),
  }),
  z.object({
    ...freeGeometry,
    kind: z.literal("shape"),
    shape: z.enum(Object.keys(shapes) as (keyof typeof shapes)[]),
    color: color.default("#a16e82"),
  }),
]);
export type FreeItem = z.infer<typeof freeItemSchema>;
export const FREE_ITEM_LIMIT = 100;
const freeItems = z.array(freeItemSchema).max(FREE_ITEM_LIMIT);
const paper = z
  .object({
    title: z.string().max(4000).default(""),
    orientation: z.enum(["landscape", "portrait"]).optional(),
    /**
     * A portrait page with few places has two columns, so that they are not
     * narrow and tall. Missing on older pages, which stay as they were.
     */
    columns: z.literal(2).optional(),
    titleFont: font.default("display"),
    titleColor: color.default("#493741"),
    background: color.default("#fcf8ee"),
    patternId: id.nullable().default(null),
    /**
     * How the imported image fills the page: covering it (edges may be
     * cropped), whole with the paper color around it, or tiled.
     */
    patternFit: z.enum(["cover", "contain", "repeat"]).default("cover"),
    brandPaper: z
      .enum(brandPapers.map(({ id }) => id) as BrandPaper[])
      .nullable()
      .default(null),
    texture: z
      .enum(Object.keys(textures) as (keyof typeof textures)[])
      .default("dots"),
    /**
     * The dream this page belongs to. Missing on pages made before pages
     * had a dream: they belong to the first dream. null: no dream.
     */
    dreamId: id.nullable().optional(),
  })
  .prefault({});
export type Paper = z.infer<typeof paper>;
const cards = z
  .array(
    z.object({
      ...base,
      dream_id: id,
      goal_id: id.nullable(),
      kind: z.enum(["image", "quote"]),
      asset_id: id.nullable(),
      body: text,
      caption: text,
      color: z.enum(["lavender", "peach", "sage", "butter"]),
      position: z.number().int().min(0).max(39),
      frame: photoFrame.optional(),
      ...photoCut,
      /** Fill the card's space, cutting what overflows. Off: the whole photo. */
      fill: z.boolean().optional(),
      /** Which part stays in view when filling, in percent of each axis. */
      focus: z
        .object({
          x: z.number().min(0).max(100),
          y: z.number().min(0).max(100),
        })
        .optional(),
      /** How a phrase looks. Unset: the look of the layout. */
      font: font.optional(),
      /** Text size, in percent of the layout's size. */
      textScale: z.number().min(50).max(250).optional(),
      textColor: color.optional(),
      align: z.enum(["left", "center", "right"]).optional(),
      bold: z.boolean().optional(),
      italic: z.boolean().optional(),
    }),
  )
  .max(40);

// A dream the person said they achieved. When it has to keep happening, a
// goal with recurring sessions keeps it alive (maintenance_goal_id).
const dreamOutcome = {
  achieved_at: timestamp.nullable().default(null),
  maintenance_goal_id: id.nullable().default(null),
  // Why the dream matters, from the guide that builds the plan step by step.
  feelings: z.array(z.string().max(60)).max(8).default([]),
  why: z.string().max(800).default(""),
  /** How the person will know the dream came true. */
  finish: z.string().max(800).default(""),
  /** The promise made at the end of the interview, with its plan B. */
  commitment: z
    .object({
      made_at: timestamp,
      obstacle: z.string().max(800),
      plan_b: z.string().max(300),
    })
    .nullable()
    .default(null),
};

export const workspaceSchema = z
  .object({
    schema_version: z.literal(2),
    profile: z.object({
      id,
      age_confirmed: z.boolean(),
      journey_step: z.number().int().min(0).max(11),
      journey_completed: z.boolean(),
      template,
      tour_seen: z.boolean().default(false),
      /** The presentation of the app, shown before anything else. */
      intro_seen: z.boolean().default(false),
      editor_guide_seen: z.boolean().default(false),
      layout_chosen: z.boolean().default(false),
      active_page: id.nullable().default(null),
      intention: text,
    }),
    dream: z.object({
      ...base,
      description: text,
      answers: answersSchema,
      archived: z.boolean().default(false),
      available_time: z.string().max(800).default(""),
      ...dreamOutcome,
    }),
    other_dreams: z
      .array(
        z.object({
          ...base,
          description: text.min(1),
          archived: z.boolean().default(false),
          available_time: z.string().max(800).default(""),
          ...dreamOutcome,
        }),
      )
      .max(30)
      .default([]),
    focus_dream_id: id.nullable().default(null),
    ai_journeys: z
      .record(
        z.string(),
        z.object({
          answers: z.array(z.string().max(800)).max(8),
          /** The path waiting for the person's word, so a reload keeps it. */
          trail: z
            .object({
              dream: z.string().max(4000),
              /** The ready path it came from. */
              base: z.string().max(40).optional(),
              stages: z
                .array(
                  z.object({
                    title: z.string().max(500),
                    criterion: z.string().max(500),
                    checks: z.array(z.string().max(500)).max(5),
                    steps: z
                      .array(
                        z.object({
                          title: z.string().max(500),
                          how: z.array(z.string().max(500)).max(8),
                          tip: z.string().max(500),
                          minutes: z.number().int().min(1).max(600).nullable(),
                          days: z.number().int().min(2).max(90).optional(),
                          weekdays: z
                            .array(z.number().int().min(0).max(6))
                            .max(7)
                            .optional(),
                        }),
                      )
                      .max(20),
                  }),
                )
                .max(20),
            })
            .nullable()
            .optional(),
          extra: z.string().max(800),
          focus: z.string().max(800).optional(),
          ideas: z.array(z.string().max(500)).max(4),
          question: z.string().max(500),
          choice: z.string().max(500),
        }),
      )
      .default({}),
    goals: z
      .array(
        z.object({
          ...base,
          dream_id: id,
          parent_goal_id: id.nullable().optional(),
          reached_at: timestamp.nullable().optional(),
          success_criterion: z
            .string()
            .max(progressLimits.criterion)
            .optional(),
          routine_cycles: z.array(routineCycle).max(366).optional(),
          /**
           * A stage of the path. Older plans have goals, which hold smaller
           * goals: on the path, each one without smaller goals is a stage.
           */
          stage: z.boolean().optional(),
          /** Yes-or-no questions asked at the end of the stage. */
          checks: z
            .array(z.string().max(trailLimits.line))
            .max(trailLimits.checks)
            .optional(),
          title: text.min(1),
          target_date: date.nullable(),
          obstacle: text,
          alternative: text,
        }),
      )
      .max(100),
    tasks: z
      .array(
        z.object({
          ...base,
          goal_id: id,
          title: text.min(1),
          scheduled_on: date.nullable(),
          status: z.enum(["pending", "done"]),
          completed_at: timestamp.nullable(),
          outcome: z.string().max(progressLimits.outcome).optional(),
          /** How to do it, one short instruction at a time. */
          how: z
            .array(z.string().max(trailLimits.line))
            .max(trailLimits.how)
            .optional(),
          tip: z.string().max(trailLimits.text).optional(),
          minutes: z.number().int().min(1).max(600).optional(),
          /** A step of several days, and the moment each day was marked. */
          days: z.number().int().min(2).max(90).optional(),
          day_checks: z.array(timestamp).max(4000).optional(),
          /** A session: done for good, on these days of the week. */
          weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
          /** When the session starts ("19:30"), for its reminder. */
          time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .optional(),
        }),
      )
      .max(2000),
    gallery: z
      .array(z.object({ id, label: text, created_at: timestamp }))
      .max(40)
      .default([]),
    patterns: z
      .array(z.object({ id, label: text }))
      .max(40)
      .default([]),
    cards,
    free_items: freeItems.default([]),
    paper,
    pages: z
      .array(
        z.object({
          id,
          template,
          paper,
          cards,
          free_items: freeItems,
        }),
      )
      .default([]),
    events: z
      .array(
        z.object({
          id,
          task_id: id,
          kind: z.enum(["completed", "reopened", "rescheduled", "adapted"]),
          title: text,
          detail: text,
          created_at: timestamp,
        }),
      )
      .max(10000),
    reviews: z
      .array(
        z.object({
          ...base,
          dream_id: id,
          week_of: date,
          wins: text,
          challenges: text,
          next_step: text,
        }),
      )
      .max(1000),
    /**
     * The garden of dreams: the plant chosen, the pot, the plants that came
     * with later conquests, the days the person came to care for it and the
     * conquests already celebrated.
     */
    garden: z
      .object({
        plant: gardenPlant.nullable().default(null),
        pot: gardenPot.nullable().default(null),
        planted_on: date.nullable().default(null),
        beds: z
          .array(
            z.object({
              plant: gardenPlant,
              pot: gardenPot,
              /** The day it was planted, as a seed. Older beds have none. */
              planted_on: date.nullable().default(null),
              /**
               * Its place in the garden's ground, 0 to 8, from the back row
               * to the front one. Older beds have none and take the next
               * free place.
               */
              slot: z.number().int().min(0).max(8).nullable().default(null),
            }),
          )
          .max(9)
          .default([]),
        checkins: z.array(date).max(800).default([]),
        /**
         * Seeds used so far, to plant or to swap a plant. Older gardens have
         * none: one seed for each plant in the ground.
         */
        seeds_used: z.number().int().min(0).max(10000).nullable().default(null),
        /** The word on the little sign, chosen by the person. */
        sign: z.string().trim().max(12).nullable().default(null),
        /** Decorations earned that the person took out of the garden. */
        hidden_decor: z.array(gardenDecor).max(20).default([]),
        seen: z.array(z.string().max(40)).max(80).default([]),
      })
      .prefault({}),
    /** "Meu diário digital": a photo and a few words for each day. */
    diary: z
      .array(
        z.object({
          ...base,
          day: date,
          text: z.string().max(1000).default(""),
          difficulty: z.string().max(600).default(""),
          photo_id: id.nullable().default(null),
        }),
      )
      .max(1500)
      .default([]),
  })
  .superRefine((data, ctx) => {
    const dreams = [data.dream, ...data.other_dreams];
    const dreamIds = new Set(dreams.map((dream) => dream.id));
    const groups = [
      dreams,
      data.goals,
      data.tasks,
      data.cards,
      data.free_items,
      data.pages,
      data.patterns,
      ...data.pages.flatMap((page) => [page.cards, page.free_items]),
      data.events,
      data.reviews,
      data.diary,
    ];
    for (const group of groups)
      if (new Set(group.map((row) => row.id)).size !== group.length)
        ctx.addIssue({
          code: "custom",
          message: "Identificadores duplicados.",
        });
    const boards = [data, ...data.pages];
    const patterns = new Set(data.patterns.map((pattern) => pattern.id));
    if (
      boards.some(
        ({ paper }) => paper.patternId && !patterns.has(paper.patternId),
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Estampa da folha não encontrada.",
      });
    const allCards = boards.flatMap((board) => board.cards);
    const allFreeItems = boards.flatMap((board) => board.free_items);
    if (
      data.profile.active_page &&
      !data.pages.some((page) => page.id === data.profile.active_page)
    )
      ctx.addIssue({ code: "custom", message: "Página ativa inválida." });
    const goals = new Set(data.goals.map((goal) => goal.id));
    const goalsById = new Map(data.goals.map((goal) => [goal.id, goal]));
    if (
      data.goals.some((goal) => {
        if (!goal.parent_goal_id) return false;
        const parent = goalsById.get(goal.parent_goal_id);
        return (
          !parent ||
          parent.id === goal.id ||
          !!parent.parent_goal_id ||
          parent.dream_id !== goal.dream_id
        );
      })
    )
      ctx.addIssue({
        code: "custom",
        message: "Etapa de referência inválida.",
      });
    const tasks = new Set(data.tasks.map((task) => task.id));
    if (
      (data.focus_dream_id !== null && !dreamIds.has(data.focus_dream_id)) ||
      data.goals.some((goal) => !dreamIds.has(goal.dream_id)) ||
      allCards.some((card) => !dreamIds.has(card.dream_id)) ||
      boards.some(
        ({ paper }) => !!paper.dreamId && !dreamIds.has(paper.dreamId),
      ) ||
      data.reviews.some((review) => !dreamIds.has(review.dream_id))
    )
      ctx.addIssue({
        code: "custom",
        message: "Sonho de referência inválido.",
      });
    if (
      data.tasks.some((task) => !goals.has(task.goal_id)) ||
      allCards.some((card) => card.goal_id && !goals.has(card.goal_id))
    )
      ctx.addIssue({
        code: "custom",
        message: "Etapa de referência inválida.",
      });
    if (data.events.some((event) => !tasks.has(event.task_id)))
      ctx.addIssue({ code: "custom", message: "Ação de referência inválida." });
    if (
      data.tasks.some(
        (task) => (task.status === "done") !== (task.completed_at !== null),
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Conclusão de ação inconsistente.",
      });
    const gallery = new Set(data.gallery.map((photo) => photo.id));
    if (
      gallery.size !== data.gallery.length ||
      allCards.some((card) => card.asset_id && !gallery.has(card.asset_id)) ||
      allFreeItems.some(
        (item) => item.kind === "photo" && !gallery.has(item.asset_id),
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Galeria de imagens inconsistente.",
      });
    if (
      boards.some(
        ({ cards }) =>
          new Set(cards.map((card) => card.position)).size !== cards.length,
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Dois recortes ocupam o mesmo espaço.",
      });
    if (
      allCards.some(
        (card) => (card.kind === "image") !== (card.asset_id !== null),
      )
    )
      ctx.addIssue({ code: "custom", message: "Imagem de cartão inválida." });
  });
export type Workspace = z.infer<typeof workspaceSchema>;
export type Goal = Workspace["goals"][number];
export type Task = Workspace["tasks"][number];
export type Card = Workspace["cards"][number];
export type Review = Workspace["reviews"][number];
export type Asset = {
  id: string;
  blob: Blob;
  width: number;
  height: number;
  created_at: string;
};
export const now = () => new Date().toISOString();
export const makeId = () => crypto.randomUUID();
export function rowBase() {
  return { id: makeId(), created_at: now(), updated_at: now() };
}
export function localDate(value = new Date()) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
export function monday(value = new Date()) {
  const copy = new Date(value);
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7));
  return localDate(copy);
}
export function freshWorkspace(): Workspace {
  return workspaceSchema.parse({
    schema_version: 2,
    profile: {
      id: makeId(),
      age_confirmed: false,
      journey_step: 0,
      journey_completed: false,
      template: "scrapbook",
      intention: "Posso começar com o que tenho hoje.",
    },
    paper: { brandPaper: DEFAULT_BRAND_PAPER },
    dream: { ...rowBase(), description: "", answers: {} },
    goals: [],
    tasks: [],
    cards: [],
    gallery: [],
    events: [],
    reviews: [],
  });
}
export function migrateLegacy(value: unknown): Workspace {
  const data = freshWorkspace();
  if (!value || typeof value !== "object" || Array.isArray(value)) return data;
  const old = value as Record<string, unknown>;
  const get = (key: string) =>
    typeof old[key] === "string" ? (old[key] as string).slice(0, 4000) : "";
  for (const key of answerKeys) data.dream.answers[key] = get(key);
  data.dream.description = get("dream");
  data.profile.journey_completed = !!data.dream.description;
  if (get("goal") || get("action")) {
    const goal: Goal = {
      ...rowBase(),
      dream_id: data.dream.id,
      title: get("goal") || "Meu primeiro avanço",
      target_date: null,
      obstacle: get("obstacle"),
      alternative: get("alternative"),
    };
    data.goals.push(goal);
    if (get("action"))
      data.tasks.push({
        ...rowBase(),
        goal_id: goal.id,
        title: get("action"),
        scheduled_on: null,
        status: old.done === true ? "done" : "pending",
        completed_at: old.done === true ? now() : null,
      });
  }
  return workspaceSchema.parse(data);
}
export function changeTask(
  data: Workspace,
  taskId: string,
  patch: Partial<Pick<Task, "title" | "scheduled_on" | "status">>,
  detail = "",
) {
  const task = data.tasks.find((row) => row.id === taskId);
  if (!task) throw new Error("Ação não encontrada.");
  let kind: Workspace["events"][number]["kind"] | undefined;
  if (patch.status && patch.status !== task.status) {
    kind = patch.status === "done" ? "completed" : "reopened";
    task.completed_at = patch.status === "done" ? now() : null;
  } else if (
    patch.scheduled_on !== undefined &&
    patch.scheduled_on !== task.scheduled_on
  )
    kind = "rescheduled";
  else if (patch.title !== undefined && patch.title !== task.title)
    kind = "adapted";
  Object.assign(task, patch, { updated_at: now() });
  if (kind)
    data.events.unshift({
      id: makeId(),
      task_id: task.id,
      title: task.title,
      kind,
      detail,
      created_at: now(),
    });
}

/** Marks how many days of a step are done; with all of them, it is done. */
export function markDays(data: Workspace, taskId: string, count: number) {
  const task = data.tasks.find((row) => row.id === taskId);
  if (!task?.days) throw new Error("Passo não encontrado.");
  const checks = (task.day_checks ?? []).slice(0, Math.max(0, count));
  while (checks.length < Math.min(count, task.days)) checks.push(now());
  task.day_checks = checks;
  task.updated_at = now();
  const status = checks.length >= task.days ? "done" : "pending";
  if (status !== task.status) changeTask(data, taskId, { status });
}

/** "Já fiz": finishes the step, or marks one more of its days. */
export function doStep(data: Workspace, taskId: string) {
  const task = data.tasks.find((row) => row.id === taskId);
  if (task && isSession(task)) {
    if (!markedToday(task)) markSession(data, taskId, localDate());
  } else if (task?.days)
    markDays(data, taskId, (task.day_checks?.length ?? 0) + 1);
  else changeTask(data, taskId, { status: "done" });
}

/** Undoes "Já fiz": opens the step again, without its last day. */
export function undoStep(data: Workspace, taskId: string) {
  const task = data.tasks.find((row) => row.id === taskId);
  if (task?.days) markDays(data, taskId, (task.day_checks?.length ?? 0) - 1);
  else changeTask(data, taskId, { status: "pending" });
}

/** A step done for good, on some days of the week, until it is ended. */
export const isSession = (task: Task) =>
  !!task.weekdays?.length && task.status === "pending";

/** Whether a day of the step was marked on this date. */
export const marksOn = (task: Task, day: string) =>
  !!task.day_checks?.some((at) => localDate(new Date(at)) === day);

/** Marks or unmarks one day of a session. */
export function markSession(data: Workspace, taskId: string, day: string) {
  const task = data.tasks.find((row) => row.id === taskId);
  if (!task || !isSession(task) || day > localDate())
    throw new Error("Esta sessão não está disponível.");
  const at = day === localDate() ? now() : new Date(`${day}T12:00:00`);
  task.day_checks = marksOn(task, day)
    ? task.day_checks!.filter((item) => localDate(new Date(item)) !== day)
    : [...(task.day_checks ?? []), new Date(at).toISOString()].sort();
  task.updated_at = now();
}

/** Sets how often a pending step is done; what was marked stays. */
export function setStepPace(task: Task, { days, weekdays }: Pace) {
  if (task.status === "done") return;
  if (weekdays?.length) {
    task.weekdays = weekdays;
    // The days of the week take the place of one date.
    task.scheduled_on = null;
    delete task.days;
    return;
  }
  const ended = isSession(task);
  delete task.weekdays;
  delete task.time;
  if (!days) {
    delete task.days;
    delete task.day_checks;
    return;
  }
  // Only "Já fiz" finishes a step: one day at least is still ahead.
  if (ended) task.day_checks = task.day_checks?.slice(-(days - 1));
  task.days = Math.max(days, (task.day_checks?.length ?? 0) + 1);
}

/** Whether a day of the step was marked today. */
export const markedToday = (task: Task) => marksOn(task, localDate());
