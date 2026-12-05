// The next-step answer. The model first writes what the evidence shows and
// what is missing, then decides: a new step, "goal reached" or one question.
// The server checks the decision and asks again when it repeats itself.
import { type Suggestion, validText } from "./plan.ts";
import {
  bookkeepingType,
  daysWithProgress,
  repeatsCompletedStage,
  type StepContext,
  type StepType,
  tasksAreSimilar,
} from "./progress.ts";

export type StepKind = "step" | "reached" | "question";

export interface StepInput {
  mode: "step";
  dream: string;
  goal: string;
  completed: string;
  time: string;
  level?: "first" | "milestone" | "goal";
  context?: StepContext;
  /** Goals that already exist, so a goal suggestion does not repeat them. */
  existing?: string[];
  /** Answers the app can show. Older apps only show a step. */
  allowed: StepKind[];
}

const decisions: Record<string, StepKind> = {
  passo: "step",
  alcancada: "reached",
  perguntar: "question",
};
const names: Record<StepKind, string> = {
  step: "passo",
  reached: "alcancada",
  question: "perguntar",
};
const stepTypes: StepType[] = ["preparar", "fazer", "registrar", "conferir"];

export function parseAllowed(value: unknown): StepKind[] | null {
  if (value === undefined) return ["step"];
  if (
    !Array.isArray(value) ||
    !value.includes("step") ||
    !value.every((kind) => kind === "step" || kind in names)
  )
    return null;
  return [...new Set(value as StepKind[])];
}

/** Input for the step prompt: clear field names and the evidence in one place. */
export function stepModelInput(input: StepInput) {
  const context = input.context;
  return {
    sonho: input.dream,
    meta: input.goal,
    criterio: context?.criterion || "Não informado",
    ...(input.completed
      ? {
          passo_acabado: {
            tarefa: input.completed,
            data: context?.completedOn ?? "",
            como_foi: context?.outcome || "(sem anotação)",
          },
        }
      : {}),
    feitos_antes: (context?.done ?? []).map((entry) => ({
      tarefa: entry.task,
      data: entry.on ?? "",
      como_foi: entry.outcome || "(sem anotação)",
    })),
    previstos: context?.pending ?? [],
    ...(context ? { dias_com_passo_feito: daysWithProgress(context) } : {}),
    tempo_disponivel: input.time || "Não informado",
    respostas_permitidas: input.allowed.map((kind) => names[kind]),
  };
}

/** JSON schema for providers that can enforce one (Gemini). */
export const stepAnswerSchema = {
  type: "OBJECT",
  properties: {
    feito: { type: "STRING" },
    falta: { type: "STRING" },
    decisao: { type: "STRING", enum: Object.keys(decisions) },
    tipo: { type: "STRING", enum: stepTypes },
    texto: { type: "STRING" },
    opcoes: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["feito", "falta", "decisao", "tipo", "texto", "opcoes"],
  propertyOrdering: ["feito", "falta", "decisao", "tipo", "texto", "opcoes"],
};

export interface StepAnswer {
  suggestion: Suggestion;
  type: StepType | null;
}

export function parseStepAnswer(
  value: unknown,
  allowed: StepKind[],
): StepAnswer {
  if (!value || typeof value !== "object")
    throw new Error("Resposta de IA inválida.");
  const answer = value as Record<string, unknown>;
  // Some models still answer in the short format of older prompts.
  if (answer.kind === "step" && validText(answer.step))
    return {
      suggestion: { kind: "step", step: answer.step.trim() },
      type: null,
    };
  const kind = decisions[String(answer.decisao)];
  if (!kind || !allowed.includes(kind) || !validText(answer.texto, 600))
    throw new Error("Resposta de IA inválida.");
  const text = String(answer.texto).trim();
  const type = stepTypes.includes(answer.tipo as StepType)
    ? (answer.tipo as StepType)
    : null;
  if (kind === "reached")
    return { suggestion: { kind, reason: text }, type: "conferir" };
  if (kind === "question") {
    const ideas = Array.isArray(answer.opcoes)
      ? answer.opcoes
          .filter((idea): idea is string => validText(idea, 80))
          .map((idea) => idea.trim())
          .slice(0, 4)
      : [];
    return { suggestion: { kind, question: text, ideas }, type: "conferir" };
  }
  if (text.length > 500) throw new Error("Resposta de IA inválida.");
  return { suggestion: { kind: "step", step: text }, type };
}

export type Rejection = {
  reason: "repeat" | "stage" | "bookkeeping";
  feedback: string;
};

/** Returns why a suggested step cannot be used, or null when it can. */
export function reviewStepAnswer(
  input: StepInput,
  answer: StepAnswer,
): Rejection | null {
  if (answer.suggestion.kind !== "step") return null;
  if (input.level === "milestone" || input.level === "goal") return null;
  const step = answer.suggestion.step;
  const done = [
    input.completed,
    ...(input.context?.done ?? []).map((entry) => entry.task),
  ].filter(Boolean);
  const existing = [...done, ...(input.context?.pending ?? [])];
  const options = [
    input.allowed.includes("reached") &&
      'Se as provas já cumprem o critério, use a decisao "alcancada".',
    input.allowed.includes("question") &&
      'Se falta um resultado que só a pessoa sabe, use a decisao "perguntar".',
  ]
    .filter(Boolean)
    .join(" ");
  const repeated = existing.find((title) => tasksAreSimilar(step, title));
  if (repeated)
    return {
      reason: "repeat",
      feedback: `O texto "${step}" repete o passo "${repeated}". ${options} Senão, sugira uma ação diferente.`,
    };
  if (repeatsCompletedStage(step, done))
    return {
      reason: "stage",
      feedback: `O texto "${step}" volta a uma etapa já concluída. ${options} Senão, sugira a próxima etapa.`,
    };
  const recent = done.slice(0, 2);
  const bookkeeping =
    answer.type === "registrar" ||
    answer.type === "conferir" ||
    bookkeepingType(step) !== null;
  if (bookkeeping && recent.some((title) => bookkeepingType(title) !== null))
    return {
      reason: "bookkeeping",
      feedback: `A pessoa já fez um passo de anotar ou conferir. Não sugira outro. ${options} Senão, sugira a próxima ação de fazer.`,
    };
  return null;
}

/** Used when the model keeps proposing more notes: ask the person directly. */
export function fallbackQuestion(input: StepInput): Suggestion {
  const target = input.context?.criterion || input.goal;
  return {
    kind: "question",
    question: `Pelo que você já fez, isto já aconteceu: “${target}”?`,
    ideas: ["Sim, já aconteceu", "Ainda não"],
  };
}
