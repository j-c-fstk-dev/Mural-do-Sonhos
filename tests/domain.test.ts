import { readFileSync } from "node:fs";
import {
  doStep,
  freshWorkspace as newData,
  markDays,
  localDate as dayOf,
  markSession,
  setStepPace,
  undoStep,
} from "../src/data/model";
import {
  addStage as newStage,
  addSteps as newSteps,
  dreamTrail as trailOf,
  untouchedStages as untouched,
} from "../src/data/trail";
import { milestones, returns, visitSource } from "../src/data/milestones";
import { carePoints as pointsOf } from "../src/data/garden";
import { findPaths, isSure, readPaths, readSources } from "../src/data/paths";
import { parseSuggestion } from "../supabase/functions/_shared/plan";
import {
  parseTrailInput,
  readTrail,
} from "../supabase/functions/_shared/trail";
import { waitToRetry } from "../supabase/functions/_shared/patience";
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeTask,
  freshWorkspace,
  localDate,
  migrateLegacy,
  monday,
  now,
  rowBase,
  workspaceSchema,
  type Goal,
  type Workspace,
} from "../src/data/model";
import { addDream } from "../src/data/dreams";
import { localRepository } from "../src/data/repository";

const map = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (key: string) => map.get(key) || null,
    setItem: (key: string, value: string) => map.set(key, value),
    removeItem: (key: string) => map.delete(key),
  },
});

/** A plan as older versions of the app wrote it: goals with goals inside. */
function addPlan(
  data: Workspace,
  plan: {
    dream: string;
    goals: {
      title: string;
      step: string;
      milestone?: string;
      criterion?: string;
    }[];
  },
) {
  const dream = addDream(data, plan.dream);
  data.focus_dream_id = dream.id;
  const write = (title: string, parent?: string, criterion = "") => {
    const goal: Goal = {
      ...rowBase(),
      dream_id: dream.id,
      parent_goal_id: parent,
      title,
      success_criterion: criterion,
      target_date: null,
      obstacle: "",
      alternative: "",
    };
    data.goals.push(goal);
    return goal;
  };
  for (const item of plan.goals) {
    const root = write(item.title);
    const goal = item.milestone
      ? write(item.milestone, root.id, item.criterion)
      : root;
    if (item.step)
      data.tasks.push({
        ...rowBase(),
        goal_id: goal.id,
        title: item.step,
        scheduled_on: null,
        status: "pending",
        completed_at: null,
      });
  }
}

test("legacy migration preserves dream, editable plan and completion", () => {
  const data = migrateLegacy({
    dream: "Viver do meu trabalho criativo",
    goal: "Criar portfólio",
    action: "Escolher três trabalhos",
    done: true,
    obstacle: "Tempo",
  });
  assert.equal(data.dream.description, "Viver do meu trabalho criativo");
  assert.equal(data.tasks[0].goal_id, data.goals[0].id);
  assert.equal(data.tasks[0].status, "done");
  assert.ok(data.tasks[0].completed_at);
  assert.equal(data.goals[0].obstacle, "Tempo");
});
test("completion, reopening and rescheduling keep distinct dated events", () => {
  const data = migrateLegacy({
    goal: "Meu portfólio",
    action: "Escolher trabalhos",
  });
  const task = data.tasks[0];
  changeTask(data, task.id, { status: "done" });
  changeTask(data, task.id, { status: "pending" });
  changeTask(data, task.id, { scheduled_on: "2026-12-01" });
  assert.deepEqual(
    data.events.map((event) => event.kind),
    ["rescheduled", "reopened", "completed"],
  );
  assert.equal(task.completed_at, null);
  assert.equal(task.scheduled_on, "2026-12-01");
  assert.ok(workspaceSchema.safeParse(data).success);
});
test("rejects orphaned relations, duplicate placement and inconsistent completions", () => {
  const data = migrateLegacy({ goal: "Meta", action: "Ação" });
  data.tasks[0].goal_id = crypto.randomUUID();
  assert.equal(workspaceSchema.safeParse(data).success, false);
  data.tasks[0].goal_id = data.goals[0].id;
  data.tasks[0].status = "done";
  assert.equal(workspaceSchema.safeParse(data).success, false);
  data.tasks[0].status = "pending";
  const quote = {
    ...rowBase(),
    dream_id: data.dream.id,
    goal_id: null,
    kind: "quote" as const,
    asset_id: null,
    body: "Um passo",
    caption: "",
    color: "sage" as const,
    position: 0,
  };
  data.cards.push(quote, { ...quote, id: crypto.randomUUID() });
  assert.equal(workspaceSchema.safeParse(data).success, false);
});
test("local dates and weekly reviews respect local calendar boundaries", () => {
  assert.equal(localDate(new Date(2026, 10, 14, 23, 59)), "2026-11-14");
  assert.equal(monday(new Date(2026, 10, 15)), "2026-11-09");
  assert.equal(monday(new Date(2026, 10, 16)), "2026-11-16");
});
test("IndexedDB repository keeps photos, replaces atomically, rejects invalid data and clears all records", async () => {
  const data = freshWorkspace();
  const asset = {
    id: crypto.randomUUID(),
    blob: new Blob(["photo"], { type: "image/jpeg" }),
    width: 20,
    height: 20,
    created_at: new Date().toISOString(),
  };
  data.gallery.push({
    id: asset.id,
    label: "Minha foto",
    created_at: asset.created_at,
  });
  await localRepository.replace(data, [asset]);
  assert.equal((await localRepository.load()).gallery[0].id, asset.id);
  assert.equal(
    await (await localRepository.asset(asset.id))?.blob.text(),
    "photo",
  );
  const bad = structuredClone(data);
  bad.schema_version = 3 as 2;
  await assert.rejects(() => localRepository.replace(bad, []));
  assert.ok(
    await localRepository.asset(asset.id),
    "Invalid replacement must preserve existing photos",
  );
  await localRepository.clear();
  assert.equal((await localRepository.assets()).length, 0);
  assert.equal((await localRepository.load()).gallery.length, 0);
});

test("dreams keep independent plans and deleting one preserves the other", async () => {
  const { focusDream, removeDream } = await import("../src/data/dreams");
  const data = freshWorkspace();
  addPlan(data, {
    dream: "Viajar com a família",
    goals: [{ title: "Escolher destino", step: "Comparar duas cidades" }],
  });
  addPlan(data, {
    dream: "Tocar violão",
    goals: [{ title: "Tocar uma música", step: "Escolher uma música" }],
  });
  const [guitar] = data.other_dreams;
  assert.equal(workspaceSchema.parse(data).goals.length, 2);
  assert.equal(focusDream(data).id, guitar.id);
  guitar.archived = true;
  assert.equal(focusDream(data).id, data.dream.id);
  guitar.archived = false;
  removeDream(data, data.dream.id);
  assert.equal(workspaceSchema.parse(data).tasks.length, 1);
  assert.equal(data.goals[0].dream_id, guitar.id);
  assert.equal(addDream(data, "Aprender a desenhar").id, data.dream.id);
});

test("AI suggestions accept structured plans and reject empty or oversized proposals", async () => {
  const { parseSuggestion } =
    await import("../supabase/functions/_shared/plan");
  assert.deepEqual(
    parseSuggestion({ kind: "step", step: " Pesquisar duas opções " }),
    { kind: "step", step: "Pesquisar duas opções" },
  );
  assert.throws(() =>
    parseSuggestion({ kind: "plan", plan: { dream: "Viajar", goals: [] } }),
  );
  assert.throws(() => parseSuggestion({ kind: "step", step: "a".repeat(501) }));
  // Goal suggestions also bring a criterion the person can edit.
  assert.deepEqual(
    parseSuggestion({
      kind: "step",
      step: "Dormir antes das 23h",
      criterion: " Cinco noites na semana ",
    }),
    {
      kind: "step",
      step: "Dormir antes das 23h",
      criterion: "Cinco noites na semana",
    },
  );
});

test("o passo feito não conclui a etapa nem a meta", async () => {
  const { setGoalReached } = await import("../src/data/dreams");
  const { parseSuggestion } =
    await import("../supabase/functions/_shared/plan");
  const result = parseSuggestion({
    kind: "plan",
    plan: {
      dream: "Viajar em família",
      goals: [
        {
          title: "Planejar a viagem",
          milestone: "Descobrir o custo",
          step: "Comparar dois destinos",
        },
      ],
    },
  });
  assert.equal(result.kind, "plan");
  if (result.kind !== "plan") return;
  const data = freshWorkspace();
  addPlan(data, result.plan);
  const [goal, milestone] = data.goals;
  assert.equal(milestone.parent_goal_id, goal.id);
  assert.equal(data.tasks[0].goal_id, milestone.id);
  changeTask(data, data.tasks[0].id, { status: "done" });
  assert.equal(milestone.reached_at, undefined);
  assert.throws(() => setGoalReached(data, goal.id, true));
  setGoalReached(data, milestone.id, true);
  setGoalReached(data, goal.id, true);
  assert.ok(goal.reached_at);
  setGoalReached(data, milestone.id, false);
  assert.equal(goal.reached_at, null);
  assert.equal(workspaceSchema.parse(data).tasks[0].status, "done");
  milestone.parent_goal_id = milestone.id;
  assert.equal(workspaceSchema.safeParse(data).success, false);
});

test("a meta não pode só repetir o sonho", async () => {
  const { restatesDream } =
    await import("../supabase/functions/_shared/progress");
  const dream = "conseguir um emprego remoto como programador";
  for (const goal of [
    "Conseguir um emprego remoto como programador",
    "Conseguir um emprego remoto como programador em seis meses",
    "Conseguir emprego como programador remoto",
    "Emprego remoto",
  ])
    assert.equal(restatesDream(goal, dream), true, goal);
  for (const goal of [
    "Montar um portfólio com três projetos",
    "Preparar currículo e perfil para vagas remotas",
    "Conseguir as primeiras entrevistas como programador",
  ])
    assert.equal(restatesDream(goal, dream), false, goal);
  assert.equal(restatesDream("Juntar dinheiro para viajar", "viajar"), false);
});

test("a IA sugere uma rotina com ritmo leve e datas espalhadas", async () => {
  const { parseSuggestion } =
    await import("../supabase/functions/_shared/plan");
  const { spreadRoutineDays, routineRequest } =
    await import("../src/data/routines");
  const { keepDreamGoing } = await import("../src/data/dreams");
  assert.deepEqual(
    parseSuggestion({
      kind: "routine",
      routine: {
        title: " Ler antes de dormir ",
        minutes: 20,
        per_week: 3,
        reason: "Ler funcionou nas três noites.",
      },
    }),
    {
      kind: "routine",
      routine: {
        title: "Ler antes de dormir",
        minutes: 20,
        perWeek: 3,
        reason: "Ler funcionou nas três noites.",
      },
    },
  );
  for (const routine of [
    { title: "Ler", minutes: 2, per_week: 3, reason: "x" },
    { title: "Ler", minutes: 20, per_week: 8, reason: "x" },
    { title: "Ler", minutes: 20.5, per_week: 3, reason: "x" },
    { title: "", minutes: 20, per_week: 3, reason: "x" },
  ])
    assert.throws(() => parseSuggestion({ kind: "routine", routine }));
  assert.deepEqual(spreadRoutineDays("2026-12-07", 3), [
    "2026-12-07",
    "2026-12-09",
    "2026-12-11",
    "2026-12-14",
    "2026-12-16",
    "2026-12-18",
  ]);
  assert.equal(spreadRoutineDays("2026-12-07", 7).length, 14);
  assert.deepEqual(spreadRoutineDays("2026-12-07", 1), [
    "2026-12-07",
    "2026-12-14",
  ]);
  const data = freshWorkspace();
  data.dream.description = "Dormir melhor";
  data.dream.available_time = "30 minutos à noite";
  const goal = keepDreamGoing(data, data.dream.id);
  data.tasks.push({
    ...rowBase(),
    goal_id: goal.id,
    title: "Ler 20 minutos",
    scheduled_on: null,
    status: "done",
    completed_at: new Date().toISOString(),
    outcome: "Dormi antes das 23h",
  });
  assert.deepEqual(routineRequest(data, goal), {
    mode: "routine",
    dream: "Dormir melhor",
    goal: "Manter: Dormir melhor",
    criterion: "",
    time: "30 minutos à noite",
    done: ["Ler 20 minutos · Como foi: Dormi antes das 23h"],
    keep: true,
  });
});

test("o sonho realizado pode continuar com uma rotina", async () => {
  const dreams = await import("../src/data/dreams");
  const { dreamTrail } = await import("../src/data/trail");
  const data = freshWorkspace();
  const old = workspaceSchema.parse({
    ...data,
    dream: { ...data.dream, achieved_at: undefined },
  });
  assert.equal(old.dream.achieved_at, null);
  assert.equal(old.dream.maintenance_goal_id, null);
  data.dream.description = "Correr uma prova de 5 km";
  data.goals.push({
    ...rowBase(),
    dream_id: data.dream.id,
    title: "Correr 5 km sem parar",
    target_date: null,
    obstacle: "",
    alternative: "",
  });
  const [goal] = data.goals;
  dreams.setGoalReached(data, goal.id, true);
  dreams.setDreamAchieved(data, data.dream.id, true);
  assert.ok(data.dream.achieved_at);
  const keep = dreams.keepDreamGoing(data, data.dream.id);
  assert.equal(dreams.keepDreamGoing(data, data.dream.id), keep);
  assert.equal(data.dream.maintenance_goal_id, keep.id);
  assert.equal(keep.title, "Manter: Correr uma prova de 5 km");
  // The routine that keeps the dream going is not a stage of the path.
  assert.deepEqual(
    dreamTrail(data, data.dream).stages.map((stage) => stage.goal.id),
    [goal.id],
  );
  assert.equal(dreamTrail(data, data.dream).finished, true);
  assert.equal(workspaceSchema.safeParse(data).success, true);
  dreams.setDreamAchieved(data, data.dream.id, false);
  dreams.stopKeepingDream(data, data.dream.id);
  assert.equal(data.dream.maintenance_goal_id, null);
  assert.ok(keep.reached_at);
  dreams.removeDream(data, data.dream.id);
  assert.equal(data.dream.achieved_at, null);
  assert.equal(data.goals.length, 0);
});

test("o contexto de um passo aceita o formato novo e o antigo", async () => {
  const { parseStepContext } =
    await import("../supabase/functions/_shared/progress");
  const context = {
    criterion: "Registrar três sessões",
    outcome: "Fiz 90 minutos",
    completedOn: "2026-12-02",
    done: [
      { task: "Escolher horário", on: "2026-12-01", outcome: "De manhã." },
    ],
    pending: ["Registrar segunda sessão"],
  };
  assert.deepEqual(parseStepContext(context), context);
  // An app that was not reloaded still sends the older shape.
  assert.deepEqual(
    parseStepContext({
      criterion: "Registrar três sessões",
      outcome: "",
      done: ["Escolher horário"],
      observations: [{ task: "Escolher horário", outcome: "Funcionou." }],
      pending: [],
    })?.done,
    [{ task: "Escolher horário", outcome: "Funcionou." }],
  );
  assert.equal(
    parseStepContext({ ...context, pending: ["a".repeat(161)] }),
    null,
  );
});

const step = (title: string) => ({ title, how: [], tip: "", minutes: null });
const trailDraft = {
  dream: "Abrir uma loja",
  stages: [
    {
      title: "Escolher os bolos",
      criterion: "Ter três bolos",
      checks: ["Tem três bolos?"],
      steps: [
        {
          title: "Listar os bolos",
          how: ["Abra o caderno"],
          tip: "Sem pressa",
          minutes: 10,
        },
        step("Calcular o preço"),
      ],
    },
    {
      title: "Vender",
      criterion: "",
      checks: [],
      steps: [step("Tirar fotos")],
    },
  ],
};

test("a trilha guarda o caminho inteiro e avança etapa por etapa", async () => {
  const trail = await import("../src/data/trail");
  const data = freshWorkspace();
  const id = trail.saveTrail(data, trailDraft, {
    interview: trail.readInterview([
      "Abrir uma loja",
      "Amo bolos",
      "",
      "Dinheiro",
      "30 minutos",
    ]),
    commitment: { obstacle: "Dinheiro", plan_b: "Faço só 5 minutos" },
  });
  assert.equal(id, data.dream.id);
  assert.equal(data.dream.why, "Amo bolos");
  assert.equal(data.dream.finish, "");
  assert.equal(data.dream.commitment?.plan_b, "Faço só 5 minutos");
  const now = () => trail.dreamTrail(data, data.dream);
  assert.deepEqual(
    now().stages.map((stage) => stage.state),
    ["now", "ahead"],
  );
  assert.equal(now().step?.title, "Listar os bolos");
  assert.deepEqual(now().step?.how, ["Abra o caderno"]);
  assert.equal(now().total, 3);

  // A step of a later stage can be done first: nothing is locked.
  changeTask(data, data.tasks[2].id, { status: "done" });
  assert.equal(now().step?.title, "Listar os bolos");
  trail.moveStep(data, data.tasks[0].id, 1);
  assert.equal(now().step?.title, "Calcular o preço");

  for (const task of now().stages[0].steps)
    changeTask(data, task.id, { status: "done" });
  // Every step done doesn't conquer the stage: the person says so.
  assert.equal(now().step, undefined);
  assert.equal(now().stage?.number, 1);
  trail.addSteps(data, now().stage!.goal.id, [{ title: "Testar o terceiro" }]);
  assert.equal(now().step?.title, "Testar o terceiro");
  trail.conquerStage(data, now().stage!.goal.id);
  // The step left behind doesn't count any more.
  assert.equal(now().total, 3);
  assert.equal(now().stage?.number, 2);
  trail.conquerStage(data, now().stage!.goal.id);
  assert.equal(now().finished, true);
  trail.addStage(data, id, { title: "Abrir as portas" });
  assert.equal(now().finished, false);
  assert.equal(workspaceSchema.safeParse(data).success, true);
});

test("um plano antigo vira trilha sem perder nada", async () => {
  const trail = await import("../src/data/trail");
  const data = freshWorkspace();
  addPlan(data, {
    dream: "Viajar",
    goals: [
      { title: "Planejar", milestone: "Saber o custo", step: "Pesquisar" },
      { title: "Juntar dinheiro", step: "Abrir poupança" },
    ],
  });
  const now = () => trail.dreamTrail(data, data.dream);
  assert.deepEqual(
    now().stages.map((stage) => [stage.goal.title, stage.parent?.title]),
    [
      ["Saber o custo", "Planejar"],
      ["Juntar dinheiro", undefined],
    ],
  );
  trail.conquerStage(data, now().stage!.goal.id);
  assert.ok(data.goals[0].reached_at, "the bigger goal follows");

  // A new path takes the place of what was not started, and only of that.
  trail.saveTrail(data, trailDraft, { dreamId: data.dream.id, replace: true });
  assert.deepEqual(
    now().stages.map((stage) => stage.goal.title),
    ["Saber o custo", "Escolher os bolos", "Vender"],
  );
  assert.equal(
    data.tasks.some((task) => task.title === "Abrir poupança"),
    false,
  );
  // Removing the only stage inside a bigger goal takes the empty one too.
  data.goals[0].reached_at = null;
  trail.removeStages(data, [data.goals[1].id]);
  assert.deepEqual(
    data.goals.map((goal) => goal.title),
    ["Escolher os bolos", "Vender"],
  );
  assert.equal(workspaceSchema.safeParse(data).success, true);
});

test("a IA do caminho: pedidos conferidos e respostas arrumadas", async () => {
  const { parseTrailInput, trailLimits } =
    await import("../supabase/functions/_shared/trail");
  const { parseSuggestion } =
    await import("../supabase/functions/_shared/plan");
  const { readInterview } = await import("../src/data/trail");
  const request = {
    mode: "trail",
    interview: readInterview(["Correr 5 km"]),
    extra: "",
    change: "",
    done: [],
  };
  assert.equal(parseTrailInput(request)?.mode, "trail");
  assert.equal(
    parseTrailInput({
      ...request,
      interview: { ...request.interview, dream: "" },
    }),
    null,
  );
  assert.equal(parseTrailInput({ ...request, extra: "a".repeat(801) }), null);
  assert.equal(
    parseTrailInput({
      mode: "how",
      dream: "Correr",
      stage: "Começar",
      step: "",
      time: "",
      trouble: "",
    }),
    null,
  );
  // An older app's requests are not of the path.
  assert.equal(parseTrailInput({ mode: "plan", answers: [] }), null);

  const answer = parseSuggestion({
    kind: "trail",
    trail: {
      dream: "Correr 5 km",
      stages: [
        {
          title: " Começar ",
          steps: [
            { title: "Separar o tênis", how: ["Olhe a sola", 3], minutes: "5" },
            { title: "separar o tênis" },
            { title: "" },
          ],
        },
        { title: "Etapa sem passos", steps: [] },
        ...Array.from({ length: 12 }, (_, i) => ({
          title: `Etapa ${i}`,
          steps: [{ title: "Correr" }],
        })),
      ],
    },
  });
  assert.equal(answer.kind, "trail");
  if (answer.kind !== "trail") return;
  assert.equal(answer.trail.stages.length, trailLimits.stages);
  assert.deepEqual(answer.trail.stages[0], {
    title: "Começar",
    criterion: "",
    checks: [],
    steps: [
      { title: "Separar o tênis", how: ["Olhe a sola"], tip: "", minutes: 5 },
    ],
  });
  assert.throws(() =>
    parseSuggestion({ kind: "trail", trail: { dream: "Correr", stages: [] } }),
  );
  assert.throws(() => parseSuggestion({ kind: "steps", steps: [] }));
});

test("rotinas registram uma sessão por dia, contam só as feitas e mantêm períodos anteriores", async () => {
  const {
    currentRoutine,
    nextRoutineDates,
    recordRoutine,
    routineCanReview,
    routineProgress,
    scheduleRoutine,
  } = await import("../src/data/routines");
  const data = freshWorkspace();
  addPlan(data, {
    dream: "Manter a rotina",
    goals: [
      {
        title: "Criar uma rotina",
        milestone: "Testar a rotina",
        step: "Preparar a agenda",
      },
    ],
  });
  const goal = data.goals[1];
  const plan = {
    title: "Estudar",
    minutes: 120,
    days: ["2026-12-01", "2026-12-03", "2026-12-05"],
  };
  scheduleRoutine(goal, plan, undefined, undefined, "2026-12-01");
  const cycle = currentRoutine(goal)!;
  assert.throws(() =>
    recordRoutine(
      goal,
      cycle.id,
      { day: "2026-12-03", status: "done", minutes: 120, note: "" },
      "2026-12-01",
    ),
  );
  recordRoutine(
    goal,
    cycle.id,
    { day: "2026-12-01", status: "partial", minutes: 90, note: "Barulho" },
    "2026-12-01",
  );
  assert.equal(routineProgress(cycle).done, 0);
  recordRoutine(
    goal,
    cycle.id,
    { day: "2026-12-01", status: "done", minutes: 120, note: "Consegui" },
    "2026-12-01",
  );
  assert.deepEqual(routineProgress(cycle), {
    done: 1,
    total: 3,
    registered: 1,
  });
  assert.throws(() =>
    scheduleRoutine(
      goal,
      { ...plan, days: plan.days.slice(1) },
      cycle.id,
      undefined,
      "2026-12-01",
    ),
  );
  assert.equal(routineCanReview(cycle, "2026-12-05"), false);
  assert.equal(routineCanReview(cycle, "2026-12-06"), true);
  assert.deepEqual(nextRoutineDates(cycle, "2026-12-06"), [
    "2026-12-08",
    "2026-12-10",
    "2026-12-12",
  ]);
  scheduleRoutine(
    goal,
    { ...plan, days: nextRoutineDates(cycle, "2026-12-06") },
    cycle.id,
    { decision: "keep", note: "Funcionou" },
    "2026-12-06",
  );
  const [saved] = workspaceSchema.parse(data).goals[1].routine_cycles!;
  assert.equal(saved.records[0].note, "Consegui");
  assert.equal(saved.review?.note, "Funcionou");
  assert.equal(currentRoutine(goal)!.records.length, 0);
  assert.equal(goal.reached_at, undefined);
});

test("barra reformulações da rotina sem bloquear uma tarefa de avanço", async () => {
  const { tasksAreSimilar } =
    await import("../supabase/functions/_shared/progress");
  const previous =
    "Anote no papel tudo que te distraiu na última sessão (ex: horas, que horas e o que foi). Com base nisso, escolha um único lugar para fazer a próxima sessão.";
  assert.equal(
    tasksAreSimilar(
      previous,
      "Anote no papel tudo que te distraiu na última sessão (horas, que horas e o que foi) e escolha um único lugar para fazer a próxima sessão.",
    ),
    true,
  );
  assert.equal(
    tasksAreSimilar(
      previous,
      "Divida a próxima tarefa em duas partes e faça só a primeira antes da pausa.",
    ),
    false,
  );
  assert.equal(
    tasksAreSimilar("Estudar matemática", "Estudar português"),
    false,
  );
});

test("reports use completion dates and keep notes from different dreams separate", async () => {
  const { reportContext } = await import("../src/data/report");
  const { addDream } = await import("../src/data/dreams");
  const data = migrateLegacy({
    dream: "Primeiro sonho",
    goal: "Portfólio",
    action: "Publicar exemplo",
  });
  const [goal] = data.goals;
  const completed = "2026-12-02T12:00:00";
  Object.assign(data.tasks[0], {
    status: "done",
    completed_at: completed,
    scheduled_on: "2026-12-01",
    outcome: "Recebi uma resposta",
  });
  const other = addDream(data, "Outro sonho");
  const otherGoal = { ...goal, ...rowBase(), dream_id: other.id };
  data.goals.push(otherGoal);
  data.tasks.push({
    ...data.tasks[0],
    ...rowBase(),
    goal_id: otherGoal.id,
    outcome: "Outra anotação",
  });
  assert.deepEqual(
    reportContext(data, data.dream.id, "2026-12-01", "2026-12-01").entries,
    [],
  );
  const { entries } = reportContext(
    data,
    data.dream.id,
    "2026-11-30",
    "2026-12-06",
  );
  assert.equal(entries.length, 1);
  assert.match(entries[0].text, /Recebi uma resposta/);
  assert.doesNotMatch(entries[0].text, /Outra anotação/);
});

test("a IA de próximo passo pode dizer que a meta foi alcançada ou perguntar", async () => {
  const { parseStepAnswer, reviewStepAnswer, stepModelInput, parseAllowed } =
    await import("../supabase/functions/_shared/decision");
  const { parseSuggestion } =
    await import("../supabase/functions/_shared/plan");
  const input = {
    mode: "step" as const,
    dream: "Dormir mais cedo",
    goal: "Desligar o celular trinta minutos antes de dormir",
    completed: "Anotar em um papel se conseguiu desligar as telas no horário",
    time: "",
    allowed: ["step", "reached", "question"] as (
      "step" | "reached" | "question"
    )[],
    context: {
      criterion: "Desligar no horário em três dias da semana",
      outcome: "",
      completedOn: "2026-12-03",
      done: [
        {
          task: "Deixar o celular carregando longe da cama",
          on: "2026-12-02",
          outcome: "Consegui",
        },
        { task: "Definir um alarme", on: "2026-12-01" },
      ],
      pending: [],
    },
  };
  const model = stepModelInput(input);
  assert.equal(model.dias_com_passo_feito, 3);
  assert.equal(model.feitos_antes[1].como_foi, "(sem anotação)");
  assert.deepEqual(model.respostas_permitidas, [
    "passo",
    "alcancada",
    "perguntar",
  ]);

  const reached = parseStepAnswer(
    {
      feito: "Conseguiu em três dias.",
      falta: "Nada.",
      decisao: "alcancada",
      tipo: "conferir",
      texto: "Você conseguiu em 01/12, 02/12 e 03/12.",
      opcoes: [],
    },
    input.allowed,
  );
  assert.deepEqual(reached.suggestion, {
    kind: "reached",
    reason: "Você conseguiu em 01/12, 02/12 e 03/12.",
  });
  assert.equal(reviewStepAnswer(input, reached), null);
  assert.deepEqual(parseSuggestion(reached.suggestion), reached.suggestion);

  const asked = parseStepAnswer(
    {
      decisao: "perguntar",
      texto: "Em 01/12 você conseguiu?",
      opcoes: ["Sim", "Não", ""],
    },
    input.allowed,
  );
  assert.deepEqual(asked.suggestion, {
    kind: "question",
    question: "Em 01/12 você conseguiu?",
    ideas: ["Sim", "Não"],
  });
  assert.throws(() =>
    parseStepAnswer({ decisao: "perguntar", texto: "Conseguiu?" }, ["step"]),
  );

  // After a note-taking step, another note or check goes back to the model.
  const record = parseStepAnswer(
    {
      decisao: "passo",
      tipo: "conferir",
      texto:
        "Conferir o papel com os registros dos três dias para ver em quantos deles conseguiu.",
    },
    input.allowed,
  );
  assert.equal(reviewStepAnswer(input, record)?.reason, "bookkeeping");
  const unlabeled = parseStepAnswer(
    {
      decisao: "passo",
      texto: "Escrever em um papel quantos dias desta semana você conseguiu.",
    },
    input.allowed,
  );
  assert.equal(reviewStepAnswer(input, unlabeled)?.reason, "bookkeeping");
  const action = parseStepAnswer(
    {
      decisao: "passo",
      tipo: "fazer",
      texto:
        "Hoje, terceira tentativa: deixe o celular carregando na sala às 22h.",
    },
    input.allowed,
  );
  assert.equal(reviewStepAnswer(input, action), null);
  const repeated = parseStepAnswer(
    {
      decisao: "passo",
      tipo: "fazer",
      texto: "Deixar o celular carregando longe da cama",
    },
    input.allowed,
  );
  assert.equal(reviewStepAnswer(input, repeated)?.reason, "repeat");

  assert.deepEqual(parseAllowed(undefined), ["step"]);
  assert.equal(parseAllowed(["reached"]), null);
});

test("só passos de anotar ou conferir contam como registro", async () => {
  const { bookkeepingType } =
    await import("../supabase/functions/_shared/progress");
  assert.equal(bookkeepingType("Anotar se conseguiu hoje"), "registrar");
  assert.equal(
    bookkeepingType("Verificar no papel se conseguiu desligar o celular"),
    "conferir",
  );
  assert.equal(bookkeepingType("Escrever o primeiro capítulo"), null);
  assert.equal(bookkeepingType("Marcar uma consulta com a dentista"), null);
  assert.equal(bookkeepingType("Deixar o celular longe da cama"), null);
});

test("lembretes: mensagens por tempo longe e horários das sessões", async () => {
  const { dailyReminder, sessionReminder } =
    await import("../supabase/functions/_shared/reminders");
  const { upcomingSessions, scheduleRoutine, recordRoutine } =
    await import("../src/data/routines");
  const day = new Date("2026-12-08T12:00:00Z");
  const next = new Date("2026-12-09T12:00:00Z");
  // The text changes from one day to the next, and with the time away.
  assert.notEqual(dailyReminder(1, day).body, dailyReminder(1, next).body);
  assert.notEqual(dailyReminder(1, day).body, dailyReminder(5, day).body);
  assert.match(dailyReminder(30, day).body, /guardad/);
  assert.match(dailyReminder(31, day).body, /dar um tempo/);
  assert.equal(dailyReminder(2, day).url, "/#/hoje");
  assert.doesNotMatch(sessionReminder().body, /undefined/);

  const data = freshWorkspace();
  data.goals.push({
    ...rowBase(),
    dream_id: data.dream.id,
    title: "Ler antes de dormir",
    target_date: null,
    obstacle: "",
    alternative: "",
  });
  const [goal] = data.goals;
  scheduleRoutine(
    goal,
    {
      title: "Ler",
      minutes: 20,
      days: ["2026-12-07", "2026-12-08", "2026-12-10"],
      time: "21:30",
    },
    undefined,
    undefined,
    "2026-12-07",
  );
  assert.equal(workspaceSchema.safeParse(data).success, true);
  const now = new Date(2026, 11, 7, 22, 0);
  // Past sessions and recorded ones are left out; times are local.
  recordRoutine(
    goal,
    goal.routine_cycles![0].id,
    { day: "2026-12-07", status: "done", minutes: 20, note: "" },
    "2026-12-07",
  );
  assert.deepEqual(upcomingSessions(data, now), [
    new Date(2026, 11, 8, 21, 30).toISOString(),
    new Date(2026, 11, 10, 21, 30).toISOString(),
  ]);
  goal.routine_cycles![0].time = null;
  assert.deepEqual(upcomingSessions(data, now), []);
  goal.routine_cycles![0].time = "25:00";
  assert.equal(workspaceSchema.safeParse(data).success, false);
  // Older routines, without a time, still load.
  delete (goal.routine_cycles![0] as { time?: string | null }).time;
  assert.equal(
    workspaceSchema.parse(data).goals[0].routine_cycles![0].time,
    null,
  );
});

test("cada página do mural pode ser de um sonho", async () => {
  const { addDream, boardDreamId, dreamPages, removeDream, setBoardDream } =
    await import("../src/data/dreams");
  const { applyPlan, planOf } = await import("../src/data/cloudPlan");
  const second = crypto.randomUUID();
  const data = freshWorkspace();
  data.dream.description = "Viajar pelo Brasil";
  const house = addDream(data, "Ter minha casa");
  const goalOf = (dreamId: string, title: string) => {
    const goal = {
      ...rowBase(),
      dream_id: dreamId,
      title,
      target_date: null,
      obstacle: "",
      alternative: "",
    };
    data.goals.push(goal);
    return goal;
  };
  const trip = goalOf(data.dream.id, "Juntar dinheiro");
  const deposit = goalOf(house.id, "Dar a entrada");
  const card = (goal_id: string | null, position: number) => ({
    ...rowBase(),
    dream_id: data.dream.id,
    goal_id,
    kind: "quote" as const,
    asset_id: null,
    body: "Um passo",
    caption: "",
    color: "sage" as const,
    position,
  });
  data.pages.push({
    id: second,
    template: "free",
    cards: [card(trip.id, 0), card(null, 1)],
    free_items: [],
    paper: structuredClone(data.paper),
  });
  // Pages made before this change belong to the first dream.
  assert.equal(boardDreamId(data, data.pages[0].paper), data.dream.id);
  assert.deepEqual(
    dreamPages(data, data.dream.id).map((page) => page.number),
    [1, 2],
  );

  // Moving the page to another dream drops the goal of the first dream.
  setBoardDream(data, second, house.id);
  assert.equal(data.pages[0].paper.dreamId, house.id);
  assert.deepEqual(
    data.pages[0].cards.map((item) => [item.dream_id, item.goal_id]),
    [
      [house.id, null],
      [house.id, null],
    ],
  );
  data.pages[0].cards[0].goal_id = deposit.id;
  assert.equal(workspaceSchema.safeParse(data).success, true);
  assert.deepEqual(
    dreamPages(data, house.id).map((page) => page.id),
    [second],
  );
  assert.throws(() => setBoardDream(data, second, "missing"));
  const broken = structuredClone(data);
  broken.pages[0].paper.dreamId = "missing";
  assert.equal(workspaceSchema.safeParse(broken).success, false);

  // Restoring the plan elsewhere keeps the link when the dream is there.
  const other = freshWorkspace();
  other.pages.push(structuredClone(data.pages[0]));
  other.pages.push({
    ...structuredClone(data.pages[0]),
    id: crypto.randomUUID(),
    paper: { ...data.pages[0].paper, dreamId: crypto.randomUUID() },
  });
  other.pages[1].cards = [];
  applyPlan(other, JSON.parse(JSON.stringify(planOf(data))));
  assert.equal(other.pages[0].paper.dreamId, house.id);
  assert.equal(other.pages[0].cards[0].goal_id, deposit.id);
  assert.equal(other.pages[1].paper.dreamId, null);
  assert.equal(other.paper.dreamId, undefined);

  // Deleting a dream keeps its pages, without a dream.
  removeDream(data, house.id);
  assert.equal(data.pages[0].paper.dreamId, null);
  assert.deepEqual(
    data.pages[0].cards.map((item) => [item.dream_id, item.goal_id]),
    [
      [data.dream.id, null],
      [data.dream.id, null],
    ],
  );
  assert.equal(workspaceSchema.safeParse(data).success, true);
  setBoardDream(data, null, null);
  assert.deepEqual(dreamPages(data, data.dream.id), []);
});

test("a cópia na nuvem leva só o plano e mantém o mural do aparelho", async () => {
  const { planOf, applyPlan, planIsEmpty } =
    await import("../src/data/cloudPlan");
  // Device A: a dream with a goal and a step.
  const phone = freshWorkspace();
  phone.dream.description = "Viajar pelo Brasil";
  phone.goals.push({
    ...rowBase(),
    dream_id: phone.dream.id,
    title: "Juntar dinheiro",
    target_date: null,
    obstacle: "",
    alternative: "",
  });
  phone.tasks.push({
    ...rowBase(),
    goal_id: phone.goals[0].id,
    title: "Abrir uma poupança",
    scheduled_on: null,
    status: "pending",
    completed_at: null,
  });
  phone.profile.journey_completed = true;
  const plan = JSON.parse(JSON.stringify(planOf(phone)));
  assert.equal("cards" in plan || "gallery" in plan || "pages" in plan, false);
  assert.equal(plan.version, 1);

  // Device B: its own mural, with a card tied to a goal that is not in
  // the plan.
  const laptop = freshWorkspace();
  assert.equal(planIsEmpty(laptop), true);
  laptop.goals.push({
    ...rowBase(),
    dream_id: laptop.dream.id,
    title: "Meta antiga",
    target_date: null,
    obstacle: "",
    alternative: "",
  });
  laptop.cards.push({
    ...rowBase(),
    dream_id: laptop.dream.id,
    goal_id: laptop.goals[0].id,
    kind: "quote",
    asset_id: null,
    body: "Um passo",
    caption: "",
    color: "sage",
    position: 0,
  });
  applyPlan(laptop, plan);
  assert.equal(laptop.dream.description, "Viajar pelo Brasil");
  assert.deepEqual(
    laptop.goals.map((goal) => goal.title),
    ["Juntar dinheiro"],
  );
  assert.equal(laptop.tasks[0].title, "Abrir uma poupança");
  assert.equal(laptop.profile.journey_completed, true);
  // The mural stays, now pointing at the plan's dream.
  assert.equal(laptop.cards.length, 1);
  assert.equal(laptop.cards[0].dream_id, phone.dream.id);
  assert.equal(laptop.cards[0].goal_id, null);
  assert.equal(workspaceSchema.safeParse(laptop).success, true);
  assert.equal(planIsEmpty(laptop), false);

  // A broken copy changes nothing.
  const before = JSON.stringify(laptop);
  assert.throws(() => applyPlan(laptop, { ...plan, tasks: [{}] }));
  assert.throws(() => applyPlan(laptop, { version: 2 }));
  assert.throws(() => applyPlan(laptop, null));
  assert.equal(JSON.stringify(laptop), before);
});

test("a cópia com fotos leva o mural junto, só quando a pessoa escolhe", async () => {
  const { applyPlan, muralIsEmpty, muralPhotoIds, planOf } =
    await import("../src/data/cloudPlan");
  const phone = freshWorkspace();
  phone.dream.description = "Viajar pelo Brasil";
  const photo = { id: crypto.randomUUID(), label: "Praia", created_at: now() };
  const pattern = { id: crypto.randomUUID(), label: "Flores" };
  phone.gallery.push(photo);
  phone.patterns.push(pattern);
  phone.paper.patternId = pattern.id;
  phone.cards.push({
    ...rowBase(),
    dream_id: phone.dream.id,
    goal_id: null,
    kind: "image",
    asset_id: photo.id,
    body: "Praia",
    caption: "",
    color: "sage",
    position: 0,
  });
  const second = crypto.randomUUID();
  phone.pages.push({
    id: second,
    template: "free",
    cards: [],
    free_items: [],
    paper: structuredClone(phone.paper),
  });
  phone.profile.template = "polaroid";

  // Without photos the copy has no mural, as before.
  const plain = JSON.parse(JSON.stringify(planOf(phone)));
  assert.equal(plain.version, 1);
  assert.equal("mural" in plain, false);
  const full = JSON.parse(JSON.stringify(planOf(phone, true)));
  assert.equal(full.version, 2);
  assert.deepEqual(
    muralPhotoIds(full.mural).sort(),
    [photo.id, pattern.id].sort(),
  );
  // A copy says if it has the mural; a mismatch is refused.
  assert.throws(() => applyPlan(freshWorkspace(), { ...full, version: 1 }));
  assert.throws(() => applyPlan(freshWorkspace(), { ...plain, version: 2 }));

  // Restoring with the mural replaces the mural of the other device.
  const laptop = freshWorkspace();
  assert.equal(muralIsEmpty(laptop), true);
  laptop.profile.active_page = null;
  laptop.cards.push({
    ...rowBase(),
    dream_id: laptop.dream.id,
    goal_id: null,
    kind: "quote",
    asset_id: null,
    body: "Só aqui",
    caption: "",
    color: "sage",
    position: 0,
  });
  assert.equal(muralIsEmpty(laptop), false);
  applyPlan(laptop, full);
  assert.equal(laptop.profile.template, "polaroid");
  assert.deepEqual(
    laptop.cards.map((card) => [card.body, card.dream_id]),
    [["Praia", phone.dream.id]],
  );
  assert.equal(laptop.pages[0].id, second);
  assert.equal(laptop.paper.patternId, pattern.id);
  assert.equal(workspaceSchema.safeParse(laptop).success, true);

  // Restoring without the mural keeps the device's own mural.
  const tablet = freshWorkspace();
  tablet.cards.push({
    ...laptop.cards[0],
    body: "Do tablet",
    asset_id: null,
    kind: "quote",
    dream_id: tablet.dream.id,
  });
  applyPlan(tablet, plain);
  assert.deepEqual(
    tablet.cards.map((card) => card.body),
    ["Do tablet"],
  );
});

test("as cópias das funções para o painel do Supabase estão atualizadas", async () => {
  const { buildDashboardFunction, dashboardFunctions } =
    // @ts-expect-error The build script is plain JavaScript.
    await import("../scripts/build-dashboard-function.mjs");
  const { readFileSync } = await import("node:fs");
  for (const output of Object.keys(dashboardFunctions))
    assert.equal(
      readFileSync(output, "utf8"),
      await buildDashboardFunction(output),
      output,
    );
});

test("the garden grows with conquests and dries without care", async () => {
  const { gardenState, careStreak } = await import("../src/data/garden");
  const { diaryNotes, weekSummary } = await import("../src/data/diary");
  const { applyPlan, planOf } = await import("../src/data/cloudPlan");
  const data = migrateLegacy({
    dream: "Viajar",
    goal: "Juntar dinheiro",
    action: "Abrir poupança",
    done: true,
  });
  data.garden.plant = "cacto";
  data.garden.pot = "azul";
  data.garden.planted_on = "2026-03-01";
  data.garden.checkins = ["2026-03-01", "2026-03-02"];
  data.tasks[0].completed_at = new Date("2026-03-02T15:00:00").toISOString();
  let state = gardenState(data, "2026-03-02");
  assert.equal(state.stage, 1);
  assert.equal(state.health, "viva");
  assert.equal(state.level, "vaso");
  assert.deepEqual(
    state.fresh.map((unlock) => unlock.id),
    ["step-1"],
  );
  assert.equal(careStreak(data, "2026-03-02"), 2);
  assert.equal(gardenState(data, "2026-03-04").health, "sede");
  assert.equal(gardenState(data, "2026-03-05").health, "murcha");
  assert.equal(gardenState(data, "2026-03-07").health, "seca");
  // A diary entry is care too, and the plant gets better.
  data.diary.push({
    ...rowBase(),
    day: "2026-03-07",
    text: "Voltei",
    difficulty: "Cansaço",
    photo_id: null,
  });
  assert.equal(gardenState(data, "2026-03-07").health, "viva");
  // A big goal reached: a flower, a bed and a new plant to choose.
  data.goals[0].reached_at = new Date("2026-03-07T10:00:00").toISOString();
  state = gardenState(data, "2026-03-07");
  assert.equal(state.level, "canteiro");
  // A big goal gives 2 seeds, and the bed has 4 places.
  assert.equal(state.seeds, 2);
  assert.equal(state.plantsToChoose, 2);
  // Points since planting: 1 step, 3 days watered or written, 1 big goal.
  assert.equal(state.points, 1 + 3 + 5);
  // A seed starts at the beginning and grows with its own points.
  const { plantSeed, carePoints, pointsStage } =
    await import("../src/data/garden");
  assert.equal(plantSeed(data, "lavanda", "2026-03-07"), true);
  state = gardenState(data, "2026-03-07");
  assert.equal(state.beds[0].planted_on, "2026-03-07");
  // Planted on the day of the diary entry and the big goal: 1 + 5 points.
  assert.equal(state.beds[0].points, 6);
  assert.equal(state.beds[0].stage, 2);
  assert.equal(state.seeds, 1);
  assert.equal(pointsStage(0), 0);
  assert.equal(pointsStage(20), 5);
  assert.equal(carePoints(data, "2026-03-08", "2026-03-08"), 0);
  // It flowers too, with enough care.
  const grown = structuredClone(data);
  grown.garden.checkins.push("2026-03-08", "2026-03-09", "2026-03-10");
  for (const day of ["2026-03-08", "2026-03-09", "2026-03-10"])
    grown.diary.push({
      ...rowBase(),
      day,
      text: "",
      difficulty: "",
      photo_id: null,
    });
  for (const day of ["2026-03-09", "2026-03-10"])
    grown.goals.push({
      ...structuredClone(grown.goals[0]),
      id: crypto.randomUUID(),
      reached_at: new Date(`${day}T10:00:00`).toISOString(),
    });
  // 6 + 3 watered + 3 written + 2 big goals = 22 points.
  assert.equal(gardenState(grown, "2026-03-10").beds[0].stage, 5);
  // Decorations come with conquests: a big goal brings the little sign.
  assert.ok(state.decorEarned.includes("plaquinha"));
  assert.ok(state.decor.includes("plaquinha"));
  data.garden.hidden_decor = ["plaquinha"];
  assert.ok(!gardenState(data, "2026-03-07").decor.includes("plaquinha"));
  assert.ok(gardenState(data, "2026-03-07").decorEarned.includes("plaquinha"));
  data.garden.hidden_decor = [];
  // The sign shows a ready word, or the person's own.
  const { gardenSign, placeBeds } = await import("../src/data/garden");
  assert.equal(gardenSign(data), "Gratidão");
  data.garden.sign = "Família";
  assert.equal(gardenSign(workspaceSchema.parse(data)), "Família");
  data.garden.sign = "Uma palavra longa demais";
  assert.throws(() => workspaceSchema.parse(data));
  data.garden.sign = null;
  // The first seed took the bed's first place; the next goes where chosen,
  // if that place is free and on this level.
  assert.equal(state.beds[0].slot, 6);
  assert.deepEqual(state.openPlaces, [7, 8, 4]);
  const placing = structuredClone(data);
  placing.goals.push({
    ...structuredClone(placing.goals[0]),
    id: crypto.randomUUID(),
  });
  assert.equal(plantSeed(placing, "rosa", "2026-03-07", 0), true);
  assert.equal(placing.garden.beds[1].slot, 7);
  assert.equal(plantSeed(placing, "tulipa", "2026-03-07", 4), true);
  assert.equal(placing.garden.beds[2].slot, 4);
  // Older plants, with no place, take the next free one and keep it.
  assert.deepEqual(
    placeBeds([{ slot: null }, { slot: 6 }, { slot: null }]).map(
      (bed) => bed.slot,
    ),
    [7, 6, 8],
  );
  // A dream come true turns the bed into a garden with 9 places.
  const { bedSlots } = await import("../src/data/garden");
  assert.deepEqual(
    (["vaso", "canteiro", "jardim"] as const).map(bedSlots),
    [0, 4, 9],
  );
  // The new plants are part of the garden's data.
  grown.garden.beds.push(
    { plant: "rosa", pot: "azul", planted_on: "2026-03-10" },
    { plant: "tulipa", pot: "azul", planted_on: "2026-03-10" },
    { plant: "morango", pot: "azul", planted_on: "2026-03-10" },
  );
  assert.equal(workspaceSchema.parse(grown).garden.beds.length, 4);
  // A full bed: a seed takes the place of a plant chosen, and is used up.
  const full = structuredClone(data);
  full.garden.beds = [6, 7, 8, 4].map((slot) => ({
    plant: "rosa" as const,
    pot: "azul" as const,
    planted_on: "2026-03-07",
    slot,
  }));
  full.garden.seeds_used = null;
  for (let i = 0; i < 3; i++)
    full.goals.push({
      ...structuredClone(full.goals[0]),
      id: crypto.randomUUID(),
    });
  let fullState = gardenState(full, "2026-03-07");
  // 4 big goals give 8 seeds; older gardens count one per plant: 4 left.
  assert.equal(fullState.seeds, 4);
  assert.equal(fullState.plantsToChoose, 0);
  assert.deepEqual(fullState.swapPlaces, [6, 7, 8, 4]);
  assert.equal(plantSeed(full, "tulipa", "2026-03-07"), false);
  assert.equal(plantSeed(full, "tulipa", "2026-03-08", 8), true);
  fullState = gardenState(full, "2026-03-08");
  assert.equal(full.garden.beds.length, 4);
  assert.deepEqual(
    fullState.beds.find((bed) => bed.slot === 8),
    {
      ...fullState.beds.find((bed) => bed.slot === 8)!,
      plant: "tulipa",
      planted_on: "2026-03-08",
    },
  );
  assert.equal(fullState.beds.filter((bed) => bed.plant === "rosa").length, 3);
  assert.equal(full.garden.seeds_used, 5);
  assert.equal(fullState.seeds, 3);
  assert.equal(workspaceSchema.parse(full).garden.seeds_used, 5);
  // Without seeds, nothing can be swapped.
  full.garden.seeds_used = 8;
  assert.deepEqual(gardenState(full, "2026-03-08").swapPlaces, []);
  assert.equal(plantSeed(full, "morango", "2026-03-08", 6), false);
  assert.ok(!state.pots.includes("dourado"));
  // The week's summary and the notes for the AI.
  const week = weekSummary(data, "2026-03-02", "2026-03-08");
  assert.equal(week.cared, 2);
  assert.equal(week.goals.length, 1);
  assert.equal(week.difficulties.length, 1);
  assert.deepEqual(diaryNotes(week.entries), [
    "2026-03-07 · Diário: Voltei\n2026-03-07 · Dificuldade: Cansaço",
  ]);
  // The cloud copy takes the garden and the diary, but not the photo.
  data.diary[0].photo_id = crypto.randomUUID();
  const other = freshWorkspace();
  applyPlan(other, JSON.parse(JSON.stringify(planOf(data))));
  assert.equal(other.garden.plant, "cacto");
  assert.equal(other.diary[0].text, "Voltei");
  assert.equal(other.diary[0].photo_id, null);
  const same = structuredClone(data);
  applyPlan(same, JSON.parse(JSON.stringify(planOf(data))));
  assert.equal(same.diary[0].photo_id, data.diary[0].photo_id);
  // With photos in the cloud, the diary's photo goes along to other devices.
  const { planPhotoIds } = await import("../src/data/cloudPlan");
  const withPhotos = JSON.parse(JSON.stringify(planOf(data, true)));
  assert.ok(planPhotoIds(withPhotos).includes(data.diary[0].photo_id!));
  assert.deepEqual(planPhotoIds(JSON.parse(JSON.stringify(planOf(data)))), []);
  const synced = freshWorkspace();
  applyPlan(synced, withPhotos);
  assert.equal(synced.diary[0].photo_id, data.diary[0].photo_id);
  // A dream come true makes the plant flower, even without a big goal.
  const dreamer = structuredClone(data);
  dreamer.goals[0].reached_at = null;
  dreamer.dream.achieved_at = new Date("2026-03-07T11:00:00").toISOString();
  state = gardenState(dreamer, "2026-03-07");
  assert.equal(state.level, "jardim");
  assert.equal(state.stage, 5);
  // The diary's month starts on Monday, with blanks before the first day.
  const { monthDays, shiftMonth } = await import("../src/data/diary");
  const december = monthDays("2026-12");
  assert.equal(december.indexOf("2026-12-01"), 1);
  assert.equal(december.filter(Boolean).length, 31);
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  // Older copies without a garden keep the device's own.
  const old = JSON.parse(JSON.stringify(planOf(freshWorkspace())));
  delete old.garden;
  delete old.diary;
  const kept = structuredClone(data);
  applyPlan(kept, old);
  assert.equal(kept.garden.plant, "cacto");
  assert.equal(kept.diary.length, 1);
});

test("a Hotmart sale gives access by the buyer's e-mail", async () => {
  const { purchaseChange } =
    await import("../supabase/functions/_shared/hotmart");
  const now = new Date("2026-12-15T12:00:00Z");
  const options = { products: [], days: 365, now };
  const sale = (event: string, extra: Record<string, unknown> = {}) => ({
    id: "evt-1",
    event,
    version: "2.0.0",
    creation_date: Date.parse("2026-12-15T11:59:00Z"),
    data: {
      product: { id: 123 },
      buyer: { email: " Ana@Mail.com " },
      purchase: { transaction: "HP123", status: "APPROVED", ...extra },
    },
  });
  const paid = purchaseChange(sale("PURCHASE_APPROVED"), options);
  assert.equal(paid.kind, "record");
  if (paid.kind !== "record") return;
  assert.equal(paid.email, "ana@mail.com");
  assert.equal(paid.transaction, "HP123");
  assert.equal(paid.status, "active");
  assert.equal(paid.eventAt, "2026-12-15T11:59:00.000Z");
  assert.equal(paid.validUntil, "2027-12-15T12:00:00.000Z");
  // A subscription lasts until the next charge, and 3 days more.
  const monthly = purchaseChange(
    sale("PURCHASE_APPROVED", {
      date_next_charge: Date.parse("2027-01-15T00:00:00Z"),
    }),
    options,
  );
  assert.equal(
    monthly.kind === "record" && monthly.validUntil,
    "2027-01-18T00:00:00.000Z",
  );
  const refund = purchaseChange(sale("PURCHASE_REFUNDED"), options);
  assert.equal(refund.kind === "record" && refund.status, "revoked");
  // A cancelled subscription ends when the period paid does.
  const cancel = purchaseChange(
    {
      id: "evt-2",
      event: "SUBSCRIPTION_CANCELLATION",
      data: {
        product: { id: 123 },
        subscriber: { email: "ana@mail.com" },
        date_next_charge: Date.parse("2027-01-15T00:00:00Z"),
      },
    },
    options,
  );
  assert.equal(cancel.kind === "record" && cancel.status, "ends");
  assert.equal(
    cancel.kind === "record" && cancel.validUntil,
    "2027-01-15T00:00:00.000Z",
  );
  // The path tried on the sales page comes along; other marks do not.
  const { pathByMark, pathMark } = await import("../src/data/startedDream");
  const marked = (sck: unknown) => {
    const change = purchaseChange(
      sale("PURCHASE_APPROVED", { origin: { sck } }),
      options,
    );
    return change.kind === "record" ? change.startedPath : undefined;
  };
  for (const path of bankPaths) {
    const mark = pathMark(path.id);
    assert.match(mark, /^[a-z0-9]{1,30}$/, path.id);
    assert.equal(pathByMark(bankPaths, marked(mark)!)?.id, path.id);
  }
  for (const other of [undefined, "", "instagram", "sonho", "sonho'; --"])
    assert.equal(marked(other), null);
  // Other events, other products and sales with no e-mail change nothing.
  assert.equal(
    purchaseChange(sale("PURCHASE_DELAYED"), options).kind,
    "ignore",
  );
  assert.equal(
    purchaseChange(sale("PURCHASE_APPROVED"), { ...options, products: ["9"] })
      .kind,
    "ignore",
  );
  assert.equal(
    purchaseChange(
      { event: "PURCHASE_APPROVED", data: { purchase: { transaction: "X" } } },
      options,
    ).kind,
    "ignore",
  );
});

test("a busy AI is asked again, and other errors are not", () => {
  const busy = new Error("upstream 503");
  const slow = Object.assign(new Error("slow"), { name: "TimeoutError" });
  assert.equal(waitToRetry(busy, 0, 50_000, true), 1_500);
  assert.equal(waitToRetry(busy, 1, 50_000, true), null);
  assert.equal(waitToRetry(busy, 1, 50_000, false), 4_000);
  assert.equal(waitToRetry(busy, 2, 50_000, false), null);
  assert.equal(waitToRetry(new Error("upstream 429"), 0, 50_000, false), 1_500);
  assert.equal(waitToRetry(new TypeError("network"), 0, 50_000, true), 1_500);
  // No time left, a bad key or no credit: waiting does not help.
  assert.equal(waitToRetry(busy, 0, 5_000, false), null);
  assert.equal(waitToRetry(new Error("upstream 401"), 0, 50_000, false), null);
  assert.equal(waitToRetry(new Error("truncated"), 0, 50_000, false), null);
  // After a time-out, only with enough time for a whole new answer.
  assert.equal(waitToRetry(slow, 0, 55_000, false), 1_500);
  assert.equal(waitToRetry(slow, 0, 15_000, true), null);
});

const bankFolder = new URL("../src/caminhos/", import.meta.url);
const bankFile = (name: string) =>
  readFileSync(new URL(name, bankFolder), "utf8");
const bankPaths = [
  "saude",
  "mente",
  "dinheiro",
  "trabalho",
  "negocios",
  "estudos",
  "relacoes",
  "vida",
].flatMap((name) => readPaths(bankFile(`${name}.txt`)));

test("every ready path is whole and fits the limits of a path", () => {
  const sources = readSources(bankFile("fontes.txt"));
  assert.ok(bankPaths.length >= 60);
  assert.equal(
    new Set(bankPaths.map((path) => path.id)).size,
    bankPaths.length,
  );
  for (const path of bankPaths) {
    const where = (text: string) => `${path.id}: ${text}`;
    assert.match(path.id, /^[a-z0-9-]{1,40}$/);
    assert.ok(path.search.length && path.sources.length, where("search"));
    assert.ok(path.about && path.about.length <= 200, where("about"));
    for (const id of path.sources)
      assert.ok(
        sources.some((source) => source.id === id),
        where(id),
      );
    assert.ok(path.care.length <= 600, where("care"));
    assert.ok(
      path.stages.length >= 3 && path.stages.length <= 7,
      where("stages"),
    );
    assert.ok(path.stages[0].steps[0].minutes! <= 10, where("first step"));
    for (const stage of path.stages) {
      assert.ok(stage.criterion, where(stage.title));
      assert.ok(stage.checks.length >= 2, where(stage.title));
      assert.ok(
        stage.checks.every((check) => check.endsWith("?")),
        where(stage.title),
      );
      assert.ok(stage.steps.length >= 2, where(stage.title));
    }
    // Reading it as an answer cuts nothing.
    const trail = { dream: path.title, base: path.id, stages: path.stages };
    assert.deepEqual(readTrail(trail), trail, where("limits"));
    assert.ok(
      path.stages.every((stage) =>
        stage.steps.every((step) => step.how.length >= 2 && step.tip),
      ),
      where("steps"),
    );
    assert.equal(findPaths(bankPaths, path.title)[0]?.id, path.id);
  }
});

test("a dream in the person's own words finds its ready path", () => {
  const cases: [string, string | undefined][] = [
    ["Quero emagrecer 10 quilos até o verão", "emagrecer"],
    ["tomar mais água todo dia", "agua"],
    ["Abrir uma loja de bolos na minha cidade", "vender-comida"],
    ["Conseguir um emprego remoto como programador", "trabalho-remoto"],
    ["quitar minhas dívidas e limpar o nome", "sair-dividas"],
    ["comprar minha casa própria", "casa-propria"],
    ["Comprar um carro", "juntar-objetivo"],
    ["conhecer a Itália com minha mãe", "viajar"],
    ["morar em Portugal", "morar-fora"],
    ["passar no concurso da polícia", "concurso"],
    ["quero ser médica", "enem"],
    ["parar de fumar", "parar-fumar"],
    ["correr uma maratona", "correr"],
    ["aprender a tocar violão", "instrumento"],
    ["me casar na praia", "casar"],
    ["Salvar meu casamento", "relacionamento"],
    ["perder o medo de dirigir", "cnh"],
    ["ter mais tempo com meus filhos", "familia"],
    ["Ter mais disciplina", "rotina"],
    ["guardar dinheiro", "reserva"],
    ["escrever um livro", "escrever-livro"],
    ["ver a aurora boreal", undefined],
    ["Fazer balões para festas de aniversário", "por-encomenda"],
    ["Minha festa de aniversário de 40 anos", "casar"],
    ["Abrir um brechó", "revenda"],
    ["Alugar brinquedos para festas", "alugar"],
    ["Trabalhar com tráfego pago", "servico-empresas"],
    ["Criar um curso online", "produto-digital"],
    ["Vender meus aplicativos", "aplicativo"],
    ["Ser afiliado", "afiliado"],
    ["Abrir um pet shop", "ponto-fisico"],
    ["Ser manicure", "autonomo"],
  ];
  for (const [dream, id] of cases)
    assert.equal(findPaths(bankPaths, dream)[0]?.id, id, dream);
  // One loose word is not enough: then the AI looks at the list.
  const vague = "Conhecer meu ídolo e tirar uma foto com ele";
  assert.equal(isSure(findPaths(bankPaths, vague)[0], vague), false);
  assert.equal(isSure(bankPaths[0], "Quero emagrecer"), true);
  const sure = (dream: string) =>
    isSure(findPaths(bankPaths, dream)[0], dream, bankPaths);
  assert.equal(sure("Quero emagrecer 8 quilos"), true);
  assert.equal(sure("Vender bolos em casa"), true);
  assert.equal(sure("Conhecer meu pai"), false);
  // Two subjects in one dream: the AI decides which one leads.
  assert.equal(sure("Aprender inglês para viajar"), false);
});

test("a path request brings its ready paths, and a match only ids", () => {
  const interview = Object.fromEntries(
    ["dream", "why", "have", "obstacle", "time", "finish"].map((key) => [
      key,
      "algo",
    ]),
  );
  const { id, title, stages, care } = bankPaths[0];
  const asked = parseTrailInput({
    mode: "trail",
    interview,
    extra: "",
    change: "",
    done: [],
    bases: [{ base: id, dream: title, stages, care }, { base: "x" }, 3],
  });
  assert.ok(asked?.mode === "trail");
  assert.deepEqual(asked.bases, [{ base: id, dream: title, stages, care }]);
  assert.deepEqual(
    parseTrailInput({
      mode: "match",
      dream: "algo",
      finish: "",
      options: [
        { id, title },
        { id, title, about: "quem quer" },
        { id: "Não vale", title },
        null,
      ],
    }),
    {
      mode: "match",
      dream: "algo",
      finish: "",
      options: [
        { id, title },
        { id, title, about: "quem quer" },
      ],
    },
  );
  // The analysis helps the AI think; only the path itself is kept.
  const trail = { dream: title, stages };
  assert.deepEqual(
    parseSuggestion({ kind: "trail", analysis: { type: "habito" }, trail }),
    { kind: "trail", trail },
  );
  assert.deepEqual(parseSuggestion({ kind: "match", ids: [id, 3] }), {
    kind: "match",
    ids: [id],
  });
});

test("a step of several days is done after all of its days", () => {
  const data = newData();
  const goal = newStage(data, data.dream.id, { title: "Etapa" });
  newSteps(data, goal.id, [{ title: "Anotar", days: 3 }, { title: "Outro" }]);
  const [task, other] = data.tasks;
  const trail = () => trailOf(data, data.dream);
  assert.equal(trail().step?.id, task.id);
  doStep(data, task.id);
  assert.equal(task.status, "pending");
  assert.equal(task.day_checks?.length, 1);
  // Today is marked: the path goes on with the next step meanwhile.
  assert.equal(trail().step?.id, other.id);
  assert.equal(trail().done, 0);
  assert.equal(untouched(data, data.dream.id).length, 0);
  markDays(data, task.id, 3);
  assert.equal(task.status, "done");
  assert.ok(task.completed_at);
  // Three marks on the same day are one day of care.
  assert.equal(pointsOf(data, "2020-01-01"), 1);
  undoStep(data, task.id);
  assert.equal(task.status, "pending");
  assert.equal(task.day_checks?.length, 2);
  // Fewer days than the marked ones never finish the step on their own.
  setStepPace(task, { days: 2 });
  assert.equal(task.days, 3);
  setStepPace(task, {});
  assert.equal(task.day_checks, undefined);
  assert.ok(workspaceSchema.safeParse(data).success);
});

test("a step done for good becomes a session and leaves the count", async () => {
  const { upcomingSessions } = await import("../src/data/routines");
  const data = newData();
  const goal = newStage(data, data.dream.id, { title: "Etapa" });
  newSteps(data, goal.id, [
    { title: "Meditar", weekdays: [0, 1, 2, 3, 4, 5, 6] },
    { title: "Outro" },
  ]);
  const [session, step] = data.tasks;
  const trail = trailOf(data, data.dream);
  assert.equal(trail.total, 1);
  assert.equal(trail.step?.id, step.id);
  assert.deepEqual(trail.stages[0].sessions, [session]);
  doStep(data, session.id);
  doStep(data, session.id);
  assert.equal(session.status, "pending");
  assert.equal(session.day_checks?.length, 1);
  assert.equal(pointsOf(data, "2020-01-01"), 1);
  markSession(data, session.id, dayOf());
  assert.equal(session.day_checks?.length, 0);
  session.time = "19:30";
  const at = new Date("2026-03-02T12:00:00");
  assert.equal(upcomingSessions(data, at).length, 14);
  setStepPace(session, { weekdays: [1] });
  assert.equal(upcomingSessions(data, at).length, 2);
  assert.ok(workspaceSchema.safeParse(data).success);
  setStepPace(session, {});
  assert.equal(trailOf(data, data.dream).total, 2);
  assert.equal(session.time, undefined);
});

test("a reminder asks about the step of today, written on the device", async () => {
  const { pushNote } = await import("../src/data/pushNote");
  const { runInNewContext } = await import("node:vm");
  const data = newData();
  const goal = newStage(data, data.dream.id, { title: "Etapa" });
  newSteps(data, goal.id, [
    { title: "Anotar os gastos" },
    { title: "Meditar", weekdays: [0, 1, 2, 3, 4, 5, 6] },
  ]);
  const [step, session] = data.tasks;
  session.time = "19:30";
  data.garden.plant = null;
  const note = pushNote(data);
  assert.deepEqual(note.step, { id: step.id, title: step.title });
  assert.equal(note.sessions[0].title, "Meditar");
  // Nothing else of the plan goes into the note.
  assert.doesNotMatch(JSON.stringify(note), /Etapa/);

  type Message = {
    tag: string;
    title: string;
    body: string;
    url: string;
    actions?: unknown[];
  };
  const personal = runInNewContext(
    `${readFileSync(new URL("../public/push-sw.js", import.meta.url), "utf8")};personal`,
    { self: { addEventListener() {} } },
  ) as (sent: Message, note: unknown, now: Date) => Message;
  const sent = { tag: "mural-daily", title: "T", body: "Frase", url: "/#/" };
  const at = (day: number, hour = 12, minute = 0) =>
    new Date(2026, 5, day, hour, minute);
  const none = { cared: null, plant: false, step: null, sessions: [] };
  assert.equal(personal(sent, null, at(1)).body, "Frase");
  assert.equal(personal(sent, none, at(1)).body, "Frase");
  // The questions take turns.
  const turns = [1, 2, 3].map((day) =>
    personal(sent, { ...note, cared: null, plant: true }, at(day)),
  );
  assert.equal(new Set(turns.map((item) => item.url)).size, 3);
  const asked = turns.find((item) => item.body === step.title)!;
  assert.equal(asked.url, `/#/passo/${step.id}`);
  assert.equal(asked.actions?.length, 2);
  // Cared for today: the diary. Days away: the gentle words of the server.
  assert.match(
    personal(sent, { ...note, cared: "2026-06-10" }, at(10)).url,
    /diario/,
  );
  assert.equal(
    personal(sent, { ...note, cared: "2026-06-01" }, at(10)).body,
    "Frase",
  );
  const soon = { ...sent, tag: "mural-session" };
  assert.equal(personal(soon, note, at(1, 19, 16)).title, "Meditar");
  assert.equal(personal(soon, note, at(1, 9)).title, "T");
  doStep(data, session.id);
  assert.equal(pushNote(data).cared, dayOf());
});

test("the anonymous counts only carry the names of what was done", () => {
  const data = newData();
  assert.deepEqual(milestones(data), []);
  data.profile.age_confirmed = true;
  assert.deepEqual(milestones(data), ["app_entrou"]);
  data.dream.description = "Abrir uma loja de bolos";
  assert.deepEqual(milestones(data), ["app_entrou", "app_sonho"]);

  assert.deepEqual(returns("2026-12-31", "2026-12-31"), []);
  assert.deepEqual(returns("2026-12-31", "2027-01-01"), ["app_voltou_1"]);
  assert.deepEqual(returns("2026-12-01", "2026-12-31"), [
    "app_voltou_1",
    "app_voltou_7",
    "app_voltou_30",
  ]);

  assert.equal(visitSource("?src=Bio Instagram", ""), "bio-instagram");
  assert.equal(visitSource("?utm_source=ig", "https://l.instagram.com/"), "ig");
  assert.equal(visitSource("", "https://l.instagram.com/"), "instagram");
  assert.equal(visitSource("", "https://www.exemplo.com/pessoa"), "outro-site");
  assert.equal(visitSource("", ""), "");
  // A link that passed through go.hotmart.com.
  assert.equal(visitSource("?hsrc=aWdiaW8%3D", ""), "igbio");
  assert.equal(visitSource("?hsrc=%%%", ""), "");

  // Every name the app and the page can send exists in the database.
  const sql = [
    "202612310003_mural_metrics.sql",
    "202701010001_mural_sales_dream.sql",
    "202701010002_mural_trial.sql",
  ]
    .map((file) => readFileSync(`supabase/migrations/${file}`, "utf8"))
    .join("\n");
  const code = [
    "src/data/milestones.ts",
    "src/data/dreamAi.ts",
    "src/data/share.ts",
    "src/features/NewDream.tsx",
    "src/features/Today.tsx",
    "src/landing/main.ts",
    "src/App.tsx",
  ]
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  const names = new Set(
    code.match(/\b(?:app|site|ia|caminho)_[a-z]+(?:_[a-z]+)*\b/g),
  );
  assert.ok(names.size > 20);
  for (const name of names)
    if (name !== "app_voltou_") assert.ok(sql.includes(`'${name}'`), name);
});
