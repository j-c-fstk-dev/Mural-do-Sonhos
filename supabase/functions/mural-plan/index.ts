import { createClient } from "npm:@supabase/supabase-js@2";
import {
  fallbackQuestion,
  parseAllowed,
  parseStepAnswer,
  reviewStepAnswer,
  type Rejection,
  stepAnswerSchema,
  type StepInput,
  stepModelInput,
} from "../_shared/decision.ts";
import { waitToRetry } from "../_shared/patience.ts";
import {
  parseSuggestion,
  type Suggestion,
  validText,
} from "../_shared/plan.ts";
import {
  parseStepContext,
  restatesDream,
  tasksAreSimilar,
} from "../_shared/progress.ts";
import { parseTrailInput, type TrailInput } from "../_shared/trail.ts";
import {
  basePrompt,
  howPrompt,
  matchPrompt,
  morePrompt,
  nextGoalPrompt,
  planPrompt,
  reportPrompt,
  routinePrompt,
  stagePrompt,
  stepPrompt,
  trailPrompt,
} from "../_shared/prompts.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: cors });

const providers = ["zai", "openai", "anthropic", "gemini"] as const;
type Provider = (typeof providers)[number];
type Turn = { role: "user" | "assistant"; text: string };
type Attempt = { provider: Provider; model: string; apiKey: string };

// The JSON answer and, for models that think, a little reasoning must fit.
const shortAnswer = 2000;
// A whole path has up to 7 stages with 6 explained steps.
const longAnswer = 9000;

/** Thinking settings that keep small models fast and leave room for JSON. */
function geminiThinking(model: string) {
  if (/^gemini-[3-9]/i.test(model))
    return { thinkingConfig: { thinkingLevel: "low" } };
  if (/^gemini-2\.5-(?:flash|pro)/i.test(model))
    return { thinkingConfig: { thinkingBudget: /pro/i.test(model) ? 128 : 0 } };
  return {};
}

/** Sends one conversation to a provider and returns the text of the answer. */
async function callModel(
  { provider, model, apiKey }: Attempt,
  system: string,
  turns: Turn[],
  schema: object | null,
  timeout: number,
  maxTokens: number,
) {
  const signal = AbortSignal.timeout(timeout);
  let url: string;
  let headers: Record<string, string>;
  let body: unknown;
  if (provider === "gemini") {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    headers = { "x-goog-api-key": apiKey };
    body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.text }],
      })),
      generationConfig: {
        maxOutputTokens: maxTokens,
        responseMimeType: "application/json",
        ...(schema ? { responseSchema: schema } : {}),
        ...geminiThinking(model),
      },
    };
  } else if (provider === "anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    // Anthropic API keys go in x-api-key, not in a Bearer header.
    headers = { "x-api-key": apiKey, "anthropic-version": "2026-10-21" };
    body = {
      model,
      system,
      max_tokens: maxTokens,
      // Haiku thinks by default. This short task does not need it.
      ...(/^claude-haiku-5/i.test(model)
        ? { thinking: { type: "disabled" } }
        : {}),
      messages: turns.map((turn) => ({ role: turn.role, content: turn.text })),
    };
  } else {
    const zai = provider === "zai";
    const base = zai
      ? "https://api.z.ai/api/paas/v4"
      : (Deno.env.get("MURAL_AI_BASE_URL") ?? "https://api.openai.com/v1");
    url = `${base.replace(/\/+$/, "")}/chat/completions`;
    headers = { Authorization: `Bearer ${apiKey}` };
    body = {
      model,
      ...(zai
        ? {
            max_tokens: maxTokens,
            ...(/^glm-4\.7(?:-|$)/i.test(model)
              ? { thinking: { type: "disabled" } }
              : {}),
          }
        : { max_completion_tokens: maxTokens }),
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        ...turns.map((turn) => ({ role: turn.role, content: turn.text })),
      ],
    };
  }
  const response = await fetch(url, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`upstream ${response.status}`);
  const payload = await response.json();
  if (
    payload?.stop_reason === "max_tokens" ||
    payload?.choices?.[0]?.finish_reason === "length" ||
    payload?.candidates?.[0]?.finishReason === "MAX_TOKENS"
  )
    throw new Error("truncated");
  const text =
    provider === "gemini"
      ? (payload?.candidates?.[0]?.content?.parts ?? [])
          .filter(
            (part: { thought?: boolean; text?: unknown }) =>
              !part.thought && typeof part.text === "string",
          )
          .map((part: { text: string }) => part.text)
          .join("")
      : provider === "anthropic"
        ? (payload?.content ?? [])
            .filter(
              (block: { type?: string; text?: unknown }) =>
                block.type === "text" && typeof block.text === "string",
            )
            .map((block: { text: string }) => block.text)
            .join("")
        : payload?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim() || text.length > 60_000)
    throw new Error("empty");
  return text;
}

/** Asks a provider, and asks again after a moment when it is only busy. */
async function callPatiently(
  attempt: Attempt,
  system: string,
  turns: Turn[],
  schema: object | null,
  deadline: number,
  longest: number,
  maxTokens: number,
  hasReserve: boolean,
) {
  for (let tried = 0; ; tried++) {
    try {
      return await callModel(
        attempt,
        system,
        turns,
        schema,
        Math.min(deadline - Date.now(), longest),
        maxTokens,
      );
    } catch (error) {
      console.warn(
        "mural-plan upstream",
        attempt.provider,
        error instanceof Error ? error.message : "error",
      );
      const wait = waitToRetry(error, tried, deadline - Date.now(), hasReserve);
      if (wait === null) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** A request with no answer goes back to the person's limit of the day. */
async function giveBack(url: string, userId: string) {
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!serviceKey) return;
  try {
    const { error } = await createClient(url, serviceKey, {
      auth: { persistSession: false },
    }).rpc("mural_refund_ai_request", { target_user: userId });
    if (error) console.warn("mural-plan refund", error.message);
  } catch {
    console.warn("mural-plan refund");
  }
}

function readJson(text: string): unknown {
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Método inválido." });
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer "))
    return json(401, { error: "Entre na sua conta." });
  const url = Deno.env.get("SUPABASE_URL")?.trim();
  const key =
    Deno.env.get("SUPABASE_ANON_KEY")?.trim() ||
    req.headers.get("apikey")?.trim();
  const apiKey = Deno.env.get("MURAL_AI_API_KEY")?.trim();
  const model = Deno.env.get("MURAL_AI_MODEL")?.trim();
  const provider =
    Deno.env.get("MURAL_AI_PROVIDER")?.trim().toLowerCase() || "openai";
  const invalidProvider = !providers.includes(provider as Provider);
  if (!url || !key || !apiKey || !model || invalidProvider) {
    const missing = [
      !url && "SUPABASE_URL",
      !key && "SUPABASE_ANON_KEY ou cabeçalho apikey",
      !apiKey && "MURAL_AI_API_KEY",
      !model && "MURAL_AI_MODEL",
    ].filter(Boolean);
    console.warn(
      "mural-plan config",
      JSON.stringify({ missing, invalidProvider }),
    );
    return json(503, { error: "IA indisponível." });
  }

  let input:
    | TrailInput
    | StepInput
    | { mode: "plan"; answers: string[]; extra: string; focus?: string }
    | {
        mode: "report";
        period: "day" | "week";
        dream: string;
        entries: string[];
        goals: string[];
        notes: string[];
      }
    | {
        mode: "routine";
        dream: string;
        goal: string;
        criterion: string;
        time: string;
        done: string[];
        keep: boolean;
      };
  try {
    const raw = await req.text();
    if (raw.length > 32_000)
      return json(413, { error: "Respostas muito longas." });
    const value = JSON.parse(raw);
    const validList = (
      list: unknown,
      count: number,
      limit: number,
    ): list is string[] =>
      Array.isArray(list) &&
      list.length <= count &&
      list.every((item) => validText(item, limit));
    const trail = parseTrailInput(value);
    if (trail) input = trail;
    else if (
      value?.mode === "report" &&
      (value.period === "day" || value.period === "week") &&
      validText(value.dream, 600) &&
      validList(value.entries, 25, 600) &&
      validList(value.goals, 12, 500) &&
      validList(value.notes, 3, 600) &&
      (value.entries.length || value.notes.length)
    ) {
      input = {
        mode: "report",
        period: value.period,
        dream: value.dream,
        entries: value.entries,
        goals: value.goals,
        notes: value.notes,
      };
    } else if (
      value?.mode === "routine" &&
      validText(value.dream, 4000) &&
      validText(value.goal, 4000) &&
      typeof value.criterion === "string" &&
      value.criterion.length <= 800 &&
      typeof value.time === "string" &&
      value.time.length <= 800 &&
      validList(value.done, 12, 600) &&
      typeof value.keep === "boolean"
    ) {
      input = {
        mode: "routine",
        dream: value.dream,
        goal: value.goal,
        criterion: value.criterion,
        time: value.time,
        done: value.done,
        keep: value.keep,
      };
    } else if (
      value?.mode === "plan" &&
      Array.isArray(value.answers) &&
      value.answers.length === 5 &&
      value.answers.every((answer: unknown) => validText(answer, 800)) &&
      typeof value.extra === "string" &&
      value.extra.length <= 800 &&
      (value.focus === undefined ||
        (typeof value.focus === "string" && value.focus.length <= 800))
    ) {
      input = {
        mode: "plan",
        answers: value.answers,
        extra: value.extra,
        ...(value.focus?.trim() ? { focus: value.focus.trim() } : {}),
      };
    } else if (
      value?.mode === "step" &&
      [value.dream, value.goal].every((entry) => validText(entry, 4000)) &&
      // A goal can be suggested without a previous one: completed is empty.
      (validText(value.completed, 4000) ||
        (["first", "milestone", "goal"].includes(value.level) &&
          value.completed === "")) &&
      (value.existing === undefined || validList(value.existing, 15, 500)) &&
      typeof value.time === "string" &&
      value.time.length <= 800
    ) {
      const context =
        value.context === undefined
          ? undefined
          : parseStepContext(value.context);
      const allowed = parseAllowed(value.allowed);
      if (context === null || allowed === null)
        return json(400, { error: "Contexto inválido." });
      const level =
        value.level === "milestone" ||
        value.level === "goal" ||
        value.level === "first"
          ? value.level
          : undefined;
      input = {
        mode: "step",
        ...(context ? { context } : {}),
        dream: value.dream,
        goal: value.goal,
        completed: value.completed,
        time: value.time,
        ...(level ? { level } : {}),
        ...(value.existing?.length ? { existing: value.existing } : {}),
        // Goal reached and questions only make sense after a finished task.
        allowed: level ? ["step"] : allowed,
      };
    } else return json(400, { error: "Respostas inválidas." });
  } catch {
    return json(400, { error: "Respostas inválidas." });
  }

  // Set once the request counts in the day's limit.
  let claimedBy = "";
  try {
    const client = createClient(url, key, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser(authorization.slice(7));
    if (authError || !user) return json(401, { error: "Sessão inválida." });
    const { data: quota, error: quotaError } = await client.rpc(
      "mural_claim_ai_request",
    );
    if (quotaError)
      return json(503, { error: "Não foi possível confirmar seu acesso." });
    if (quota === "limited") return json(429, { error: "Limite diário." });
    if (quota !== "allowed")
      return json(403, { error: "Acesso à IA inativo." });
    claimedBy = user.id;

    const fallbackKey = Deno.env.get("MURAL_AI_ZAI_FALLBACK_API_KEY")?.trim();
    const attempts: Attempt[] = [
      { provider: provider as Provider, model, apiKey },
      ...(provider !== "zai" && fallbackKey
        ? [
            {
              provider: "zai" as const,
              model:
                Deno.env.get("MURAL_AI_ZAI_FALLBACK_MODEL")?.trim() ||
                "glm-4.7-flash",
              apiKey: fallbackKey,
            },
          ]
        : []),
    ];
    const step = input.mode === "step" && !input.level?.match(/milestone|goal/);
    const prompts: Record<TrailInput["mode"], string> = {
      trail:
        input.mode === "trail" && input.bases.length
          ? `${trailPrompt}\n\n${basePrompt}`
          : trailPrompt,
      match: matchPrompt,
      more: morePrompt,
      stage: stagePrompt,
      how: howPrompt,
    };
    // The answer each of these requests must have.
    const wanted: Record<TrailInput["mode"], Suggestion["kind"]> = {
      trail: "trail",
      match: "match",
      more: "steps",
      stage: "stage",
      how: "steps",
    };
    const long = input.mode === "trail";
    const system =
      input.mode in prompts
        ? prompts[input.mode as TrailInput["mode"]]
        : input.mode === "plan"
          ? planPrompt
          : input.mode === "report"
            ? reportPrompt
            : input.mode === "routine"
              ? routinePrompt
              : step
                ? stepPrompt
                : nextGoalPrompt;
    const firstTurn = JSON.stringify(
      step ? stepModelInput(input as StepInput) : input,
    );
    // Edge functions have a limited run time: share it among all calls, and
    // keep some for the fallback so a slow first model cannot use it up. A
    // whole path is a long answer and gets more of it.
    const deadline = Date.now() + (long ? 135_000 : 55_000);
    const reserve = long ? 55_000 : 20_000;
    let rejection: Rejection | null = null;
    // A plan whose goal repeats the dream is asked again, but still beats an
    // error if the model keeps answering the same way.
    let restated: Suggestion | null = null;
    if (attempts.length === 1 && provider !== "zai")
      console.warn("mural-plan no fallback", "MURAL_AI_ZAI_FALLBACK_API_KEY");

    for (const [index, attempt] of attempts.entries()) {
      const attemptDeadline =
        index < attempts.length - 1 ? deadline - reserve : deadline;
      const turns: Turn[] = [{ role: "user", text: firstTurn }];
      // One extra try with feedback when the step repeats the plan.
      for (let round = 0; round < 2; round++) {
        const left = attemptDeadline - Date.now();
        if (left < 4_000) {
          console.warn("mural-plan out of time", attempt.provider);
          break;
        }
        let text: string;
        try {
          text = await callPatiently(
            attempt,
            system,
            turns,
            step && attempt.provider === "gemini" ? stepAnswerSchema : null,
            attemptDeadline,
            long ? 80_000 : 20_000,
            long ? longAnswer : shortAnswer,
            index < attempts.length - 1,
          );
        } catch {
          break;
        }
        let suggestion: Suggestion;
        try {
          if (step) {
            const answer = parseStepAnswer(
              readJson(text),
              (input as StepInput).allowed,
            );
            rejection = reviewStepAnswer(input as StepInput, answer);
            if (rejection) {
              console.warn("mural-plan rejected", rejection.reason);
              turns.push(
                { role: "assistant", text },
                { role: "user", text: rejection.feedback },
              );
              continue;
            }
            suggestion = answer.suggestion;
          } else {
            suggestion = parseSuggestion(readJson(text));
            if (input.mode in wanted) {
              const mode = input.mode as TrailInput["mode"];
              const asked =
                input.mode === "trail" &&
                suggestion.kind === "question" &&
                !input.extra &&
                !input.change;
              if (suggestion.kind !== wanted[mode] && !asked) throw new Error();
              // Only what was sent can be the base or the choice.
              if (input.mode === "trail" && suggestion.kind === "trail") {
                const { base } = suggestion.trail;
                if (!input.bases.some((item) => item.base === base))
                  delete suggestion.trail.base;
              }
              if (input.mode === "match" && suggestion.kind === "match") {
                const { options } = input;
                suggestion.ids = suggestion.ids.filter((id) =>
                  options.some((item) => item.id === id),
                );
              }
              const known =
                input.mode === "more" ? [...input.done, ...input.pending] : [];
              if (suggestion.kind === "steps" && known.length) {
                const fresh = suggestion.steps.filter(
                  (item) =>
                    !known.some((title) => tasksAreSimilar(item.title, title)),
                );
                if (!fresh.length) {
                  console.warn("mural-plan rejected", "repeated steps");
                  turns.push(
                    { role: "assistant", text },
                    {
                      role: "user",
                      text: "Esses passos já estão na lista da pessoa. Sugira outros, diferentes.",
                    },
                  );
                  continue;
                }
                suggestion = { kind: "steps", steps: fresh };
              }
              if (suggestion.kind === "steps" && input.mode === "how")
                suggestion = {
                  kind: "steps",
                  steps: suggestion.steps.slice(0, 1),
                };
              return json(200, suggestion);
            }
            const existing =
              input.mode === "step" ? (input.existing ?? []) : [];
            const copy =
              suggestion.kind === "step" &&
              existing.find((title) =>
                tasksAreSimilar((suggestion as { step: string }).step, title),
              );
            if (copy) {
              console.warn("mural-plan rejected", "existing goal");
              turns.push(
                { role: "assistant", text },
                {
                  role: "user",
                  text: `A sugestão repete "${copy}", que já existe no plano. Sugira outra, diferente.`,
                },
              );
              continue;
            }
            const dreams =
              input.mode === "plan"
                ? [input.answers[0]]
                : input.mode === "step" && input.level === "goal"
                  ? [input.dream]
                  : [];
            const goalTitle =
              suggestion.kind === "plan"
                ? suggestion.plan.goals[0]?.title
                : suggestion.kind === "step" && input.mode === "step"
                  ? suggestion.step
                  : undefined;
            if (suggestion.kind === "plan") dreams.push(suggestion.plan.dream);
            if (
              goalTitle &&
              dreams.some((dream) => restatesDream(goalTitle, dream))
            ) {
              console.warn("mural-plan rejected", "goal restates dream");
              restated = suggestion;
              turns.push(
                { role: "assistant", text },
                {
                  role: "user",
                  text: `A meta "${goalTitle}" repete o sonho. Sugira uma parte grande do caminho até o sonho, com outras palavras e um resultado diferente.`,
                },
              );
              continue;
            }
            if (
              (input.mode === "step") !== (suggestion.kind === "step") ||
              (input.mode === "report") !== (suggestion.kind === "report") ||
              (input.mode === "routine") !== (suggestion.kind === "routine") ||
              (suggestion.kind === "plan" &&
                (suggestion.plan.goals.length !== 1 ||
                  !suggestion.plan.goals[0].milestone)) ||
              (input.mode === "plan" &&
                input.extra &&
                suggestion.kind === "question")
            )
              throw new Error();
          }
        } catch {
          console.warn("mural-plan invalid output", attempt.provider);
          turns.push(
            { role: "assistant", text },
            {
              role: "user",
              text: "A resposta não seguiu o formato pedido. Responda de novo só com o objeto JSON do formato indicado.",
            },
          );
          continue;
        }
        return json(200, suggestion);
      }
    }
    if (restated) return json(200, restated);
    if (step && rejection) {
      const stepInput = input as StepInput;
      if (rejection.reason === "bookkeeping")
        return json(
          200,
          stepInput.allowed.includes("question")
            ? fallbackQuestion(stepInput)
            : {
                kind: "step",
                step: "Hoje, faça de novo a ação principal da etapa e, ao terminar, conte em Como foi se deu certo.",
              },
        );
      await giveBack(url, claimedBy);
      return json(422, { error: "A sugestão repetiu um passo do plano." });
    }
    await giveBack(url, claimedBy);
    return json(502, { error: "A IA não respondeu com uma sugestão válida." });
  } catch {
    if (claimedBy) await giveBack(url, claimedBy);
    return json(502, { error: "A IA não respondeu com uma sugestão válida." });
  }
});
