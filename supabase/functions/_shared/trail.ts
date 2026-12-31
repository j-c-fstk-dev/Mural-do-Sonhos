// The whole path to a dream: stages in order, each with its small steps and
// a few questions to check, at its end, whether the person got there.

export type TrailStep = {
  title: string;
  /** How to do it, one short instruction at a time. */
  how: string[];
  tip: string;
  minutes: number | null;
} & Pace;
/** How often a step is done. With nothing, it is done in one go. */
export type Pace = {
  /** On how many days it is done, when more than one. */
  days?: number;
  /** For good, on these days of the week (0 is Sunday): a session. */
  weekdays?: number[];
};
export type TrailStage = {
  title: string;
  /** How the person knows the stage is done. */
  criterion: string;
  /** Yes-or-no questions asked at the end of the stage. */
  checks: string[];
  steps: TrailStep[];
};
export type TrailDraft = {
  dream: string;
  /** The ready path of the bank it came from, if any. */
  base?: string;
  stages: TrailStage[];
};
/** A ready path sent along with the request, for the AI to adapt. */
export type BasePath = TrailDraft & { base: string; care: string };

export const trailLimits = {
  stages: 8,
  steps: 7,
  how: 5,
  checks: 3,
  title: 160,
  line: 300,
  text: 400,
};

/** The days of a step; undefined for the usual step, done in one go. */
export function stepDays(value: unknown) {
  const days = Math.round(Number(value));
  return days >= 2 && days <= 90 ? days : undefined;
}

function stepWeekdays(value: unknown) {
  const days = (Array.isArray(value) ? value : []).filter(
    (day) => Number.isInteger(day) && day >= 0 && day <= 6,
  ) as number[];
  return [...new Set(days)].sort();
}

const text = (value: unknown, limit: number) =>
  typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").slice(0, limit).trim()
    : "";
const lines = (value: unknown, count: number, limit: number) =>
  (Array.isArray(value) ? value : [])
    .map((item) => text(item, limit))
    .filter(Boolean)
    .slice(0, count);

const pathId = (value: unknown) =>
  typeof value === "string" && /^[a-z0-9-]{1,40}$/.test(value) ? value : "";

/** Reads one step. Small slips of the model are fixed; no title, no step. */
export function readStep(value: unknown): TrailStep | null {
  if (typeof value !== "object" || value === null) return null;
  const step = value as Record<string, unknown>;
  const title = text(step.title, trailLimits.title);
  if (!title) return null;
  const minutes = Math.round(Number(step.minutes));
  const weekdays = stepWeekdays(step.weekdays);
  const days = weekdays.length ? undefined : stepDays(step.days);
  return {
    title,
    how: lines(step.how, trailLimits.how, trailLimits.line),
    tip: text(step.tip, trailLimits.text),
    minutes: minutes >= 1 && minutes <= 600 ? minutes : null,
    ...(days ? { days } : {}),
    ...(weekdays.length ? { weekdays } : {}),
  };
}

export function readSteps(value: unknown): TrailStep[] {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .map(readStep)
    .filter((step): step is TrailStep => {
      const key = step?.title.toLocaleLowerCase("pt-BR");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, trailLimits.steps);
}

export function readStage(value: unknown): TrailStage | null {
  if (typeof value !== "object" || value === null) return null;
  const stage = value as Record<string, unknown>;
  const title = text(stage.title, trailLimits.title);
  const steps = readSteps(stage.steps);
  if (!title || !steps.length) return null;
  return {
    title,
    criterion: text(stage.criterion, trailLimits.text),
    checks: lines(stage.checks, trailLimits.checks, trailLimits.line),
    steps,
  };
}

/** Reads a whole path, or null when there is no usable stage in it. */
export function readTrail(value: unknown): TrailDraft | null {
  if (typeof value !== "object" || value === null) return null;
  const trail = value as Record<string, unknown>;
  const dream = text(trail.dream, 500);
  const stages = (Array.isArray(trail.stages) ? trail.stages : [])
    .map(readStage)
    .filter((stage): stage is TrailStage => !!stage)
    .slice(0, trailLimits.stages);
  const base = pathId(trail.base);
  return dream && stages.length
    ? { dream, ...(base ? { base } : {}), stages }
    : null;
}

/** Reads the ready paths of a request; one that is not right is left out. */
function readBases(value: unknown): BasePath[] {
  return (Array.isArray(value) ? value.slice(0, 3) : []).flatMap((item) => {
    const trail = readTrail(item);
    return trail?.base
      ? [{ ...trail, base: trail.base, care: text(item.care, 600) }]
      : [];
  });
}

/** What the person told in the interview, in the order it is asked. */
export type Interview = {
  dream: string;
  why: string;
  have: string;
  obstacle: string;
  time: string;
  finish: string;
};
export const interviewKeys = [
  "dream",
  "why",
  "have",
  "obstacle",
  "time",
  "finish",
] as const;

export type TrailInput =
  | {
      mode: "trail";
      interview: Interview;
      /** The answer to the AI's own question, if it asked one. */
      extra: string;
      /** What to change in the plan it already wrote. */
      change: string;
      /** Steps already done for this dream, not to be repeated. */
      done: string[];
      /** Ready paths close to the dream. */
      bases: BasePath[];
    }
  | {
      /** Which ready paths fit the dream, by title and by who they are for. */
      mode: "match";
      dream: string;
      finish: string;
      options: { id: string; title: string; about?: string }[];
    }
  | {
      mode: "more";
      dream: string;
      stage: string;
      criterion: string;
      time: string;
      /** Finished steps, with the day and what the person told about them. */
      done: string[];
      pending: string[];
      /** The answers to the questions at the end of the stage. */
      answers: string[];
      /** What the person says is still missing. */
      missing: string;
    }
  | {
      mode: "stage";
      dream: string;
      finish: string;
      time: string;
      stages: string[];
      missing: string;
    }
  | {
      mode: "how";
      dream: string;
      stage: string;
      step: string;
      time: string;
      /** What is hard about the step: it comes back smaller. */
      trouble: string;
    };

/** Checks a request of the path modes; null when something is off. */
export function parseTrailInput(value: unknown): TrailInput | null {
  if (typeof value !== "object" || value === null) return null;
  const input = value as Record<string, unknown>;
  const str = (key: string, limit: number, needed = false) => {
    const item = input[key];
    return typeof item === "string" &&
      item.length <= limit &&
      (!needed || item.trim())
      ? item.trim()
      : null;
  };
  const list = (key: string, count: number, limit: number) => {
    const items = input[key];
    return Array.isArray(items) &&
      items.length <= count &&
      items.every((item) => typeof item === "string" && item.length <= limit)
      ? (items as string[]).map((item) => item.trim()).filter(Boolean)
      : null;
  };
  const whole = <T extends Record<string, unknown>>(parts: T) =>
    Object.values(parts).every((part) => part !== null)
      ? (parts as { [K in keyof T]: NonNullable<T[K]> })
      : null;
  if (input.mode === "trail") {
    const told = input.interview;
    if (typeof told !== "object" || told === null) return null;
    const interview = {} as Interview;
    for (const key of interviewKeys) {
      const answer = (told as Record<string, unknown>)[key];
      if (typeof answer !== "string" || answer.length > 800) return null;
      interview[key] = answer.trim() || "Não sei";
    }
    if (interview.dream === "Não sei") return null;
    const rest = whole({
      extra: str("extra", 800),
      change: str("change", 800),
      done: list("done", 30, 200),
    });
    return (
      rest && {
        mode: "trail",
        interview,
        ...rest,
        bases: readBases(input.bases),
      }
    );
  }
  if (input.mode === "match") {
    const parts = whole({
      dream: str("dream", 800, true),
      finish: str("finish", 800),
    });
    const options = (
      Array.isArray(input.options) ? input.options.slice(0, 200) : []
    )
      .map((item) => {
        const about = text(item?.about, 200);
        return {
          id: pathId(item?.id),
          title: text(item?.title, 100),
          ...(about ? { about } : {}),
        };
      })
      .filter((item) => item.id && item.title);
    return parts && options.length
      ? { mode: "match", ...parts, options }
      : null;
  }
  if (input.mode === "more") {
    const parts = whole({
      dream: str("dream", 800, true),
      stage: str("stage", 500, true),
      criterion: str("criterion", 500),
      time: str("time", 800),
      done: list("done", 20, 700),
      pending: list("pending", 20, 200),
      answers: list("answers", 6, 500),
      missing: str("missing", 800),
    });
    return parts && { mode: "more", ...parts };
  }
  if (input.mode === "stage") {
    const parts = whole({
      dream: str("dream", 800, true),
      finish: str("finish", 800),
      time: str("time", 800),
      stages: list("stages", 30, 300),
      missing: str("missing", 800),
    });
    return parts && { mode: "stage", ...parts };
  }
  if (input.mode === "how") {
    const parts = whole({
      dream: str("dream", 800, true),
      stage: str("stage", 500, true),
      step: str("step", 500, true),
      time: str("time", 800),
      trouble: str("trouble", 800),
    });
    return parts && { mode: "how", ...parts };
  }
  return null;
}
