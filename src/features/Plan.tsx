import { currentRoutine } from "../data/routines";
import { PlanTour } from "./PlanTour";
import { reportContext } from "../data/report";
import { stepContext } from "../data/goalProgress";
import { Routine } from "./Routine";
import { AiWorking } from "../components/AiWorking";
import { aiEnabled, suggest } from "../data/dreamAi";
import {
  addDream,
  allDreams,
  dreamLooksAchieved,
  goalsOutsideDream,
  linkedDreamPages,
  focusDream,
  keepDreamGoing,
  maintenanceGoal,
  pageName,
  removeDream,
  rootGoals,
  setBoardDream,
  setDreamAchieved,
  setGoalReached,
  stopKeepingDream,
} from "../data/dreams";
import { Menu } from "../components/Menu";
import { GoalCard, type GoalCardProps } from "./GoalCard";
import { NextStep } from "./NextStep";
import { formatDate } from "../data/dates";
import { useAction } from "../data/useAction";
import { useEffect, useState } from "react";
import { Check, ChevronDown, Images, Plus, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import {
  changeTask,
  localDate,
  makeId,
  monday,
  now,
  rowBase,
  type Goal,
  type Task,
} from "../data/model";
import {
  Empty,
  Feedback,
  Modal,
  PageTitle,
  Submit,
  type ScreenProps,
} from "../components/ui";
export function TaskEditor({
  store,
  task,
  onClose,
  defaultGoal,
}: ScreenProps & { task?: Task; defaultGoal?: string; onClose: () => void }) {
  const options = store.data.goals.filter(
    (goal) =>
      goal.id === task?.goal_id ||
      allDreams(store.data).some(
        (item) => item.id === goal.dream_id && !item.archived,
      ),
  );
  const [title, setTitle] = useState(task?.title || "");
  const [goalId, setGoalId] = useState(
    task?.goal_id ||
      defaultGoal ||
      options.find((goal) => goal.dream_id === focusDream(store.data).id)?.id ||
      options[0]?.id ||
      "",
  );
  const [date, setDate] = useState(task?.scheduled_on || "");
  const action = useAction();
  const selectedGoal = options.find((goal) => goal.id === goalId);
  const canSuggest =
    aiEnabled &&
    !task &&
    selectedGoal?.parent_goal_id &&
    !selectedGoal.reached_at &&
    !store.data.tasks.some((item) => item.goal_id === goalId);
  return (
    <Modal title={task ? "Editar passo" : "Novo passo"} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run(() =>
              store.mutate((data) => {
                if (task) {
                  changeTask(
                    data,
                    task.id,
                    { title: title.trim(), scheduled_on: date || null },
                    date ? `Data: ${date}` : "Sem data fixa",
                  );
                  const found = data.tasks.find((row) => row.id === task.id)!;
                  found.goal_id = goalId;
                } else
                  data.tasks.push({
                    ...rowBase(),
                    goal_id: goalId,
                    title: title.trim(),
                    scheduled_on: date || null,
                    status: "pending",
                    completed_at: null,
                  });
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          O que você vai fazer?
          <input
            autoFocus
            required
            maxLength={500}
            disabled={action.pending}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        {canSuggest && selectedGoal && (
          <button
            type="button"
            className="secondary"
            disabled={action.pending || !!title.trim()}
            onClick={() =>
              void action.run(async () => {
                const dream = allDreams(store.data).find(
                  (item) => item.id === selectedGoal.dream_id,
                );
                const result = await suggest({
                  mode: "step",
                  level: "first",
                  dream: dream?.description || selectedGoal.title,
                  goal: selectedGoal.title,
                  completed: "",
                  time: dream?.available_time || "",
                  context: stepContext(selectedGoal, store.data.tasks, "", ""),
                });
                if (result.kind !== "step")
                  throw new Error(
                    "A IA não sugeriu um passo. Tente novamente.",
                  );
                setTitle(result.step);
              })
            }
          >
            Sugerir primeiro passo com IA
          </button>
        )}
        <label>
          Para qual meta?
          <select
            required
            disabled={action.pending}
            value={goalId}
            onChange={(event) => setGoalId(event.target.value)}
          >
            {options.map((goal) => (
              <option key={goal.id} value={goal.id}>
                {goal.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quando? <span className="muted">(opcional)</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <Feedback action={action} />
        <AiWorking />
        <div className="actions">
          <button className="secondary" type="button" onClick={onClose}>
            Cancelar
          </button>
          <Submit pending={action.pending}>Salvar passo</Submit>
        </div>
      </form>
    </Modal>
  );
}
function GoalEditor({
  store,
  goal,
  dreamId,
  parentId,
  previousGoal,
  onClose,
}: ScreenProps & {
  goal?: Goal;
  dreamId: string;
  parentId?: string;
  previousGoal?: Goal;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(goal?.title || "");
  const [date, setDate] = useState(goal?.target_date || "");
  const [criterion, setCriterion] = useState(goal?.success_criterion ?? "");
  const [obstacle, setObstacle] = useState(goal?.obstacle || "");
  const [alternative, setAlternative] = useState(goal?.alternative || "");
  const action = useAction();
  const dream = allDreams(store.data).find((item) => item.id === dreamId);
  const parent = store.data.goals.find((item) => item.id === parentId);
  const small = !!parentId;
  // Goals at the same level, so the AI does not suggest one that exists.
  const siblings = store.data.goals.filter(
    (item) =>
      item.dream_id === dreamId &&
      (item.parent_goal_id ?? undefined) === parentId &&
      item.id !== goal?.id,
  );
  return (
    <Modal
      title={
        goal
          ? small
            ? "Editar etapa"
            : "Editar meta"
          : small
            ? "Nova etapa"
            : "Nova meta"
      }
      onClose={onClose}
    >
      {!goal && (
        <p className="small muted">
          {parent
            ? `Dentro de “${parent.title}”. Algo que dá para conferir em poucos dias ou semanas.`
            : "Uma etapa grande do seu sonho."}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run(() =>
              store.mutate((data) => {
                if (goal)
                  Object.assign(
                    data.goals.find((row) => row.id === goal.id)!,
                    {
                      title: title.trim(),
                      target_date: date || null,
                      success_criterion: criterion.trim(),
                      obstacle,
                      alternative,
                      updated_at: now(),
                    },
                  );
                else {
                  if (parentId) setGoalReached(data, parentId, false);
                  data.goals.push({
                    ...rowBase(),
                    dream_id: dreamId,
                    parent_goal_id: parentId,
                    success_criterion: criterion.trim(),
                    title: title.trim(),
                    target_date: date || null,
                    obstacle,
                    alternative,
                  });
                }
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          O que você quer conseguir?
          <input
            autoFocus
            required
            maxLength={500}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <details
          className="fold-link"
          open={!!(goal && (criterion || date || obstacle || alternative))}
        >
          <summary>Mais detalhes (opcional)</summary>
          <label>
            Como vou saber que consegui?
            <textarea
              rows={2}
              maxLength={500}
              placeholder="Ex.: Registrar três sessões nesta semana."
              value={criterion}
              onChange={(event) => setCriterion(event.target.value)}
            />
          </label>
          <label>
            Até quando?
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label>
            O que pode dificultar?
            <textarea
              maxLength={4000}
              rows={2}
              value={obstacle}
              onChange={(event) => setObstacle(event.target.value)}
            />
          </label>
          <label>
            O que pode ajudar se isso acontecer?
            <textarea
              rows={2}
              maxLength={4000}
              value={alternative}
              onChange={(event) => setAlternative(event.target.value)}
            />
          </label>
        </details>
        <Feedback action={action} />
        <AiWorking />
        <div className="inline-actions">
          {aiEnabled && !goal && (
            <button
              type="button"
              className="secondary"
              disabled={action.pending}
              onClick={() =>
                void action.run(async () => {
                  const answer = await suggest({
                    mode: "step",
                    level: small ? "milestone" : "goal",
                    dream:
                      dream?.description ||
                      parent?.title ||
                      previousGoal?.title ||
                      "Sonho sem descrição",
                    // For a first goal, the dream itself is the reference.
                    goal:
                      parent?.title ||
                      previousGoal?.title ||
                      dream?.description ||
                      "Primeira meta do sonho",
                    completed: previousGoal?.title ?? "",
                    time: dream?.available_time ?? "",
                    existing: siblings
                      .slice(0, 15)
                      .map((item) => item.title.slice(0, 500)),
                  });
                  if (answer.kind !== "step")
                    throw new Error("Tente pedir outra sugestão.");
                  setTitle(answer.step);
                  if (answer.criterion && !criterion.trim())
                    setCriterion(answer.criterion);
                })
              }
            >
              {previousGoal ? "Sugerir próxima meta" : "Sugerir meta com IA"}
            </button>
          )}
          <Submit pending={action.pending}>Salvar meta</Submit>
        </div>
      </form>
    </Modal>
  );
}
export { TaskRow } from "./TaskRow";
export function Plan({
  store,
  viewDream,
  newGoalDream,
  newGoalParent,
  previousGoalId,
}: ScreenProps & {
  viewDream?: string;
  newGoalDream?: string;
  newGoalParent?: string;
  previousGoalId?: string;
}) {
  const [showTour, setShowTour] = useState(false);
  const [goalEditor, setGoalEditor] = useState<Goal | "new" | null>(() =>
    allDreams(store.data).some(
      (item) => item.id === newGoalDream && !item.archived,
    )
      ? "new"
      : null,
  );
  // The link that opens the new-goal editor is used once: the address goes
  // back to the dream, so a reload does not open the editor again.
  useEffect(() => {
    if (newGoalDream)
      history.replaceState(history.state, "", `#/plano/sonho/${newGoalDream}`);
  }, [newGoalDream]);
  const [taskEditor, setTaskEditor] = useState<Task | "new" | null>(null);
  const [parentId, setParentId] = useState(newGoalParent);
  const [previousId, setPreviousId] = useState(previousGoalId);
  const [reachedGoal, setReachedGoal] = useState<Goal | null>(null);
  const [defaultGoal, setDefaultGoal] = useState("");
  const [editingDream, setEditingDream] = useState<"edit" | "new" | null>(null);
  const [viewId, setViewId] = useState<string | null>(
    newGoalDream ?? viewDream ?? null,
  );
  const [completed, setCompleted] = useState<Task | null>(null);
  const dreams = allDreams(store.data);
  const focused = focusDream(store.data);
  const shown = dreams.find((item) => item.id === viewId) ?? focused;
  const goals = store.data.goals.filter((goal) => goal.dream_id === shown.id);
  const nextStep = shown.archived
    ? undefined
    : store.data.tasks
        .filter(
          (task) =>
            task.status === "pending" &&
            goals.some((goal) => goal.id === task.goal_id && !goal.reached_at),
        )
        .sort((a, b) =>
          (a.scheduled_on ?? "9999").localeCompare(b.scheduled_on ?? "9999"),
        )[0];
  const sessionGoal = shown.archived
    ? undefined
    : goals.find((goal) => {
        const routine = goal.reached_at ? undefined : currentRoutine(goal);
        return routine?.days.some(
          (day) => !routine.records.some((record) => record.day === day),
        );
      });
  const nextGoal =
    goals.find((goal) => goal.id === nextStep?.goal_id) ??
    sessionGoal ??
    goals.find((goal) => goal.parent_goal_id && !goal.reached_at);
  const week = reportContext(store.data, shown.id, monday(), localDate());
  // First use: no dream written and no goals yet. Show only the dream card,
  // so the order on screen follows sonho → metas → passos.
  const starting =
    !shown.description &&
    !shown.archived &&
    goals.length === 0 &&
    dreams.length === 1;
  const [dream, setDream] = useState(shown.description);
  const action = useAction();
  async function removeGoal(goal: Goal) {
    if (
      !confirm(
        "Apagar esta meta e todos os passos dela? As fotos vão ficar no mural.",
      )
    )
      return;
    await action.run(() =>
      store.mutate((data) => {
        const goalIds = new Set([
          goal.id,
          ...data.goals
            .filter((item) => item.parent_goal_id === goal.id)
            .map((item) => item.id),
        ]);
        const ids = new Set(
          data.tasks
            .filter((task) => goalIds.has(task.goal_id))
            .map((task) => task.id),
        );
        data.goals = data.goals.filter((row) => !goalIds.has(row.id));
        for (const item of allDreams(data))
          if (item.maintenance_goal_id && goalIds.has(item.maintenance_goal_id))
            item.maintenance_goal_id = null;
        data.tasks = data.tasks.filter((task) => !ids.has(task.id));
        data.events = data.events.filter((event) => !ids.has(event.task_id));
        [data.cards, ...data.pages.map((page) => page.cards)]
          .flat()
          .forEach((card) => {
            if (card.goal_id && goalIds.has(card.goal_id)) {
              card.goal_id = null;
              card.updated_at = now();
            }
          });
      }),
    );
  }
  // Goals whose sheet with every step is open: only when the person asks.
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [celebrating, setCelebrating] = useState(false);
  const [planKeep, setPlanKeep] = useState(false);
  const roots = rootGoals(store.data, shown);
  const activeRoots = roots.filter((goal) => !goal.reached_at);
  const reachedRoots = roots
    .filter((goal) => goal.reached_at)
    .sort((a, b) => (b.reached_at ?? "").localeCompare(a.reached_at ?? ""));
  const keepGoal = maintenanceGoal(store.data, shown);
  const isOpen = (goal: Goal) => opened[goal.id] ?? false;
  // A goal just reached closes its sheet: the card moves to "Metas
  // alcançadas" and the celebration comes next.
  const reachedKey = goals
    .filter((goal) => goal.reached_at)
    .map((goal) => goal.id)
    .join();
  const [seenReached, setSeenReached] = useState(reachedKey);
  if (reachedKey !== seenReached) {
    setSeenReached(reachedKey);
    const before = new Set(seenReached.split(","));
    const fresh = reachedKey.split(",").filter((id) => id && !before.has(id));
    if (fresh.some((id) => opened[id]))
      setOpened((state) => {
        const next = { ...state };
        for (const id of fresh) delete next[id];
        return next;
      });
  }
  // The parts below the dream are titles until the person opens one; opening
  // one closes the others. A dream without goals shows its goals open.
  const [openPart, setOpenPart] = useState<PlanPart | null>(null);
  const part = openPart ?? (roots.length ? null : "goals");
  const togglePart = (name: PlanPart) =>
    setOpenPart(part === name ? "none" : name);
  function showPart(name: PlanPart, section: number) {
    setOpenPart(name);
    window.setTimeout(() => {
      const target = document.getElementById(`plan-section-${section}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    }, 50);
  }
  function showGoal(goal: Goal) {
    setOpenPart("goals");
    setOpened((state) => ({
      ...state,
      [goal.id]: true,
      ...(goal.parent_goal_id ? { [goal.parent_goal_id]: true } : {}),
    }));
    window.setTimeout(() => {
      const target = document.getElementById(`plan-goal-${goal.id}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    }, 50);
  }
  // "Fiz!" on the next step: the same as ticking it in its goal.
  function finishStep(task: Task) {
    const goal = goals.find((item) => item.id === task.goal_id);
    void action
      .run(() =>
        store.mutate((data) => changeTask(data, task.id, { status: "done" })),
      )
      .then((ok) => {
        if (ok && goal && (aiEnabled || goal.parent_goal_id))
          setCompleted(task);
      });
  }
  function toggleReached(goal: Goal) {
    void action
      .run(() =>
        store.mutate((data) => setGoalReached(data, goal.id, !goal.reached_at)),
      )
      .then((ok) => {
        if (ok && !goal.reached_at) setReachedGoal(goal);
      });
  }
  function newGoal(parent?: Goal, previous?: Goal) {
    setPreviousId(previous?.id);
    setParentId(parent?.id);
    setOpenPart("goals");
    setGoalEditor("new");
  }
  function achieveDream() {
    void action
      .run(() => store.mutate((data) => setDreamAchieved(data, shown.id, true)))
      .then((ok) => {
        if (ok) setCelebrating(true);
      });
  }
  function startKeeping() {
    void action
      .run(() => store.mutate((data) => void keepDreamGoing(data, shown.id)))
      .then((ok) => {
        if (ok) {
          setPlanKeep(true);
          setCelebrating(false);
        }
      });
  }
  const cardProps: GoalCardProps = {
    store,
    goals,
    archived: shown.archived,
    isOpen,
    toggle: (goal) =>
      setOpened((state) => ({ ...state, [goal.id]: !isOpen(goal) })),
    onEdit: setGoalEditor,
    onRemove: (goal) => void removeGoal(goal),
    onReached: toggleReached,
    onAddSmallGoal: (goal) => newGoal(goal),
    onAddStep: (goal) => {
      setDefaultGoal(goal.id);
      setTaskEditor("new");
    },
    onEditTask: setTaskEditor,
    onFinish: finishStep,
    onTaskDone: (task, goal) => {
      if (aiEnabled || goal.parent_goal_id) setCompleted(task);
    },
    hint: (goal) =>
      aiEnabled &&
      goal.parent_goal_id &&
      !goal.reached_at &&
      !store.data.tasks.some((task) => task.goal_id === goal.id)
        ? "Em Adicionar passo, você pode pedir uma ideia à IA ou escrever seu primeiro passo."
        : null,
  };
  const status = shown.archived
    ? "Pausado"
    : shown.achieved_at
      ? keepGoal
        ? "Realizado · mantendo"
        : "Realizado"
      : "Em andamento";
  const dreamLabel = (item: (typeof dreams)[number]) =>
    `${item.description || "Meu primeiro sonho"}${item.archived ? " · Pausado" : item.achieved_at ? " · Realizado" : ""}`;
  return (
    <>
      <PageTitle eyebrow="MEU PLANO" title="Meus sonhos" />
      <section
        className="dream-banner plan-section"
        id="plan-section-1"
        tabIndex={-1}
        aria-label="Meu sonho"
      >
        <div className="dream-banner-top">
          <span className="eyebrow">
            {starting ? "PRIMEIRO, O SONHO" : "MEU SONHO"}
          </span>
          {!starting && (
            <span
              className={`dream-status ${shown.archived ? "is-paused" : shown.achieved_at ? "is-achieved" : ""}`}
            >
              {status}
            </span>
          )}
          {!starting && (
            <Menu label="Opções do sonho">
              {(close) => (
                <>
                  {(shown.description || shown.archived) && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        setDream(shown.description);
                        setEditingDream("edit");
                      }}
                    >
                      Editar meu sonho
                    </button>
                  )}
                  {shown.description && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        setDream("");
                        setEditingDream("new");
                      }}
                    >
                      Novo sonho
                    </button>
                  )}
                  {aiEnabled && (
                    <a
                      href={
                        shown.description && !shown.archived
                          ? `#/novo-sonho/${shown.id}`
                          : "#/novo-sonho"
                      }
                      onClick={close}
                    >
                      Me ajude a montar meu plano
                    </a>
                  )}
                  {!shown.archived && (
                    <a
                      href={`#/montar-plano/${shown.description ? shown.id : "novo"}`}
                      onClick={close}
                    >
                      Montar com a escada, passo a passo
                    </a>
                  )}
                  {!shown.archived && shown.id !== focused.id && (
                    <button
                      type="button"
                      disabled={action.pending}
                      onClick={() => {
                        close();
                        void action.run(() =>
                          store.mutate((data) => {
                            data.focus_dream_id = shown.id;
                          }),
                        );
                      }}
                    >
                      Mostrar no Início
                    </button>
                  )}
                  {shown.description && !shown.archived && (
                    <button
                      type="button"
                      disabled={action.pending}
                      onClick={() => {
                        close();
                        if (shown.achieved_at)
                          void action.run(() =>
                            store.mutate((data) =>
                              setDreamAchieved(data, shown.id, false),
                            ),
                          );
                        else achieveDream();
                      }}
                    >
                      {shown.achieved_at
                        ? "Reabrir sonho"
                        : "Realizei este sonho"}
                    </button>
                  )}
                  {(shown.description || shown.archived) && (
                    <button
                      type="button"
                      disabled={action.pending}
                      onClick={() => {
                        close();
                        void action.run(() =>
                          store.mutate((data) => {
                            const target = allDreams(data).find(
                              (item) => item.id === shown.id,
                            );
                            if (target) target.archived = !target.archived;
                            if (
                              target?.archived &&
                              data.focus_dream_id === shown.id
                            )
                              data.focus_dream_id = null;
                          }),
                        );
                      }}
                    >
                      {shown.archived ? "Retomar sonho" : "Pausar sonho"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setShowTour(true);
                    }}
                  >
                    Ver tutorial
                  </button>
                  {shown.description && (
                    <button
                      type="button"
                      className="danger"
                      disabled={action.pending}
                      onClick={() => {
                        close();
                        if (
                          confirm(
                            "Apagar este sonho, suas metas e seus passos? As fotos do mural ficam guardadas.",
                          )
                        )
                          void action.run(() =>
                            store.mutate((data) => removeDream(data, shown.id)),
                          );
                      }}
                    >
                      Excluir sonho
                    </button>
                  )}
                </>
              )}
            </Menu>
          )}
        </div>
        <h2>{shown.description || "Qual é o seu sonho?"}</h2>
        {!shown.description && (
          <p>Com as suas palavras: o que você quer para a sua vida?</p>
        )}
        {dreams.length > 1 && (
          <label>
            Qual sonho você quer ver?
            <select
              value={shown.id}
              onChange={(event) => setViewId(event.target.value)}
            >
              {dreams.map((item) => (
                <option key={item.id} value={item.id}>
                  {dreamLabel(item)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!shown.description && !shown.archived && (
          <div className="inline-actions">
            <button
              onClick={() => {
                setDream("");
                setEditingDream("edit");
              }}
            >
              <Pencil size={17} /> Escrever meu sonho
            </button>
            <a className="button secondary" href="#/montar-plano">
              Montar passo a passo
            </a>
          </div>
        )}
      </section>
      {starting && (
        <div className="plan-starting-note">
          <button className="text-button" onClick={() => setShowTour(true)}>
            Ver como funciona
          </button>
        </div>
      )}
      {!starting && (
        <>
          {dreamLooksAchieved(store.data, shown) && (
            <section className="surface dream-outcome">
              <h2>Você realizou este sonho?</h2>
              <p>Todas as metas deste sonho foram alcançadas.</p>
              <div className="inline-actions">
                <button disabled={action.pending} onClick={achieveDream}>
                  Sim, realizei!
                </button>
                <button
                  className="secondary"
                  onClick={() => newGoal(undefined, reachedRoots[0])}
                >
                  Ainda não, falta algo
                </button>
              </div>
            </section>
          )}
          {shown.achieved_at && (
            <section className="surface dream-outcome is-achieved">
              <p className="eyebrow">SONHO REALIZADO</p>
              <h2>
                Você realizou este sonho em{" "}
                {formatDate(localDate(new Date(shown.achieved_at)))}
              </h2>
              {keepGoal ? (
                <>
                  <p>
                    Para manter o sonho vivo, siga a rotina. As sessões também
                    aparecem no Início.
                  </p>
                  <Routine
                    key={keepGoal.id}
                    store={store}
                    goal={keepGoal}
                    startPlanning={planKeep}
                  />
                  <button
                    className="text-button"
                    disabled={action.pending}
                    onClick={() => {
                      if (
                        confirm(
                          "Parar a rotina deste sonho? As sessões feitas ficam no histórico.",
                        )
                      )
                        void action.run(() =>
                          store.mutate((data) =>
                            stopKeepingDream(data, shown.id),
                          ),
                        );
                    }}
                  >
                    Parar a rotina
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Se este sonho precisa continuar acontecendo, crie uma rotina
                    com os dias e o tempo de cada sessão. Se foi uma conquista
                    única, ele fica guardado assim.
                  </p>
                  {!shown.archived && (
                    <button
                      className="secondary"
                      disabled={action.pending}
                      onClick={startKeeping}
                    >
                      Criar rotina para manter
                    </button>
                  )}
                </>
              )}
            </section>
          )}
          <PlanFold
            section={0}
            title="Meu próximo passo"
            className="next-step-card"
            open={part === "next"}
            onToggle={() => togglePart("next")}
          >
            {nextStep ? (
              <>
                <p className="next-step-title">{nextStep.title}</p>
                <div className="inline-actions">
                  <button
                    disabled={action.pending}
                    onClick={() => finishStep(nextStep)}
                  >
                    <Check size={17} /> Fiz!
                  </button>
                  {nextGoal && nextGoal.id !== keepGoal?.id && (
                    <button
                      className="text-button"
                      onClick={() => showGoal(nextGoal)}
                    >
                      Ver a meta
                    </button>
                  )}
                </div>
              </>
            ) : (
              !sessionGoal && (
                <p>
                  {shown.archived
                    ? "Este sonho está pausado."
                    : shown.achieved_at
                      ? "Nenhum passo agora. Quando quiser, comece um novo sonho."
                      : "Abra uma meta e adicione um passo ou planeje sessões."}
                </p>
              )
            )}
            {sessionGoal && sessionGoal.id !== keepGoal?.id && (
              <Routine
                key={sessionGoal.id}
                store={store}
                goal={sessionGoal}
                compact
              />
            )}
            {sessionGoal && sessionGoal.id === keepGoal?.id && !nextStep && (
              <p>Sua próxima sessão está na rotina do sonho, acima.</p>
            )}
            {!nextStep &&
              nextGoal &&
              nextGoal.id !== keepGoal?.id &&
              !shown.archived && (
                <button
                  className="secondary"
                  onClick={() => showGoal(nextGoal)}
                >
                  Abrir meta
                </button>
              )}
          </PlanFold>
          <PlanFold
            section={2}
            title="Minhas metas"
            className="goals-fold"
            open={part === "goals"}
            onToggle={() => togglePart("goals")}
          >
            {roots.length > 0 && (
              <button
                className="goals-new"
                onClick={() => newGoal()}
                disabled={shown.archived || store.data.goals.length >= 100}
              >
                <Plus size={17} /> Nova meta
              </button>
            )}
            <Feedback action={action} />
            {!roots.length && !shown.archived && (
              <Empty title="Crie sua primeira meta">
                <p>
                  Exemplo: se seu sonho é tocar violão, uma meta pode ser
                  aprender uma música.
                </p>
                <button onClick={() => newGoal()}>Criar primeira meta</button>
              </Empty>
            )}
            <div className="goal-list">
              {activeRoots.map((goal) => (
                <GoalCard {...cardProps} goal={goal} key={goal.id} />
              ))}
            </div>
            {reachedRoots.length > 0 && (
              <details className="reached-goals">
                <summary>Metas alcançadas ({reachedRoots.length})</summary>
                <div className="goal-list">
                  {reachedRoots.map((goal) => (
                    <GoalCard {...cardProps} goal={goal} key={goal.id} />
                  ))}
                </div>
              </details>
            )}
          </PlanFold>
          <PlanFold
            section={3}
            title="Meu progresso"
            open={part === "progress"}
            onToggle={() => togglePart("progress")}
          >
            {week.entries.length ? (
              <ul className="progress-list">
                {week.entries.slice(0, 3).map((entry, index) => (
                  <li key={index}>
                    <span className="small muted">{formatDate(entry.day)}</span>{" "}
                    {entry.label}: {entry.title}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                O que você fizer nesta semana aparece aqui.
              </p>
            )}
            <div className="inline-actions">
              <a href="#/historico">Ver tudo o que já fiz</a>
              {shown.id === focused.id && <a href="#/revisao">Minha semana</a>}
            </div>
          </PlanFold>
          {shown.description && <DreamMural store={store} dreamId={shown.id} />}
        </>
      )}
      {celebrating && (
        <Modal title="Sonho realizado!" onClose={() => setCelebrating(false)}>
          <p className="celebrate-mark" aria-hidden="true">
            ✦
          </p>
          <p>
            Parabéns! Você realizou “{shown.description}”. Cada passo contou.
          </p>
          <p>
            <strong>Esse sonho precisa continuar acontecendo?</strong> Por
            exemplo: dormir cedo todo dia, praticar um instrumento ou se
            exercitar.
          </p>
          <div className="inline-actions">
            <button disabled={action.pending} onClick={startKeeping}>
              Sim, quero manter com uma rotina
            </button>
            <button className="secondary" onClick={() => setCelebrating(false)}>
              Não, foi uma conquista
            </button>
          </div>
          <Feedback action={action} />
        </Modal>
      )}
      {showTour && (
        <PlanTour
          onClose={() => setShowTour(false)}
          onCreate={() => {
            setShowTour(false);
            setDream("");
            setEditingDream("new");
          }}
          onShowSection={(section) => {
            setShowTour(false);
            const name = (["next", null, "goals", "progress"] as const)[
              section
            ];
            if (name) showPart(name, section);
            else
              window.setTimeout(() => {
                const target = document.getElementById(
                  `plan-section-${section}`,
                );
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: "start" });
              }, 50);
          }}
        />
      )}
      {goalEditor && (
        <GoalEditor
          store={store}
          dreamId={shown.id}
          previousGoal={
            goalEditor === "new"
              ? goals.find((goal) => goal.id === previousId && goal.reached_at)
              : undefined
          }
          parentId={
            goalEditor === "new"
              ? parentId
              : (goalEditor.parent_goal_id ?? undefined)
          }
          goal={goalEditor === "new" ? undefined : goalEditor}
          onClose={() => setGoalEditor(null)}
        />
      )}{" "}
      {reachedGoal && (
        <Modal
          title={
            reachedGoal.parent_goal_id ? "Etapa concluída!" : "Meta alcançada!"
          }
          onClose={() => setReachedGoal(null)}
        >
          <p>
            {reachedGoal.parent_goal_id ? "Você concluiu" : "Você alcançou"} “
            {reachedGoal.title}”. Quer planejar o próximo degrau?
          </p>
          <div className="inline-actions">
            <button
              onClick={() => {
                setPreviousId(reachedGoal.id);
                setParentId(reachedGoal.parent_goal_id ?? undefined);
                setReachedGoal(null);
                setGoalEditor("new");
              }}
            >
              {reachedGoal.parent_goal_id
                ? "Criar próxima etapa"
                : "Criar próxima meta"}
            </button>
            <button
              className="text-button"
              onClick={() => setReachedGoal(null)}
            >
              Agora não
            </button>
          </div>
        </Modal>
      )}
      {taskEditor && (
        <TaskEditor
          store={store}
          task={taskEditor === "new" ? undefined : taskEditor}
          defaultGoal={defaultGoal}
          onClose={() => setTaskEditor(null)}
        />
      )}{" "}
      {completed && (
        <NextStep
          store={store}
          task={completed}
          onClose={() => setCompleted(null)}
          onCreate={(goalId) => {
            setCompleted(null);
            setDefaultGoal(goalId);
            setTaskEditor("new");
          }}
        />
      )}
      {editingDream && (
        <Modal
          title={editingDream === "new" ? "Novo sonho" : "Meu sonho principal"}
          onClose={() => setEditingDream(null)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void action
                .run(() =>
                  store.mutate((data) => {
                    const target =
                      editingDream === "new"
                        ? addDream(data, dream.trim())
                        : allDreams(data).find((item) => item.id === shown.id);
                    if (!target) throw new Error("Sonho indisponível.");
                    target.description = dream.trim();
                    target.updated_at = now();
                    if (editingDream === "new") data.focus_dream_id = target.id;
                  }),
                )
                .then((ok) => {
                  if (ok) {
                    if (editingDream === "new") setViewId(null);
                    setEditingDream(null);
                  }
                });
            }}
          >
            <label>
              O que você quer fazer um dia?
              <textarea
                autoFocus
                required
                maxLength={4000}
                rows={5}
                value={dream}
                onChange={(event) => setDream(event.target.value)}
              />
            </label>
            <Feedback action={action} />
            <div className="inline-actions">
              <Submit pending={action.pending}>Salvar sonho</Submit>
              {editingDream === "new" && aiEnabled && (
                <a href="#/novo-sonho" onClick={() => setEditingDream(null)}>
                  Criar com ajuda da IA →
                </a>
              )}
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

type PlanPart = "next" | "goals" | "progress" | "none";

/** A part of the dream screen: only its title until the person opens it. */
function PlanFold({
  section,
  title,
  className = "",
  open,
  onToggle,
  children,
}: {
  section: number;
  title: string;
  className?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = `plan-section-${section}`;
  return (
    <section
      className={`surface plan-section plan-fold ${className}`}
      id={id}
      tabIndex={-1}
      data-open={open}
    >
      <h2>
        <button
          type="button"
          className="plan-fold-toggle"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={onToggle}
        >
          {title}
          <ChevronDown size={20} aria-hidden="true" />
        </button>
      </h2>
      {open && (
        <div className="plan-fold-body" id={`${id}-body`}>
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * The mural pages linked to this dream. Nothing is linked on its own: the
 * person chooses a page, or makes a new one, when they want to.
 */
function DreamMural({
  store,
  dreamId,
}: ScreenProps & {
  dreamId: string;
}) {
  const action = useAction();
  const [choosing, setChoosing] = useState(false);
  const pages = linkedDreamPages(store.data, dreamId);
  const all = [
    { id: null as string | null, number: 1, paper: store.data.paper },
    ...store.data.pages.map((page, index) => ({
      id: page.id as string | null,
      number: index + 2,
      paper: page.paper,
    })),
  ].filter(({ paper }) => paper.dreamId !== dreamId);
  function open(pageId: string | null) {
    void action
      .run(() =>
        store.mutate((data) => {
          data.profile.active_page = pageId;
        }),
      )
      .then((ok) => {
        if (ok) location.hash = "#/mural";
      });
  }
  function link(pageId: string | null) {
    const lost = goalsOutsideDream(store.data, pageId, dreamId).length;
    if (
      lost &&
      !confirm(
        lost === 1
          ? "Um recorte desta página está ligado a uma meta de outro sonho e vai perder essa ligação. Continuar?"
          : `${lost} recortes desta página estão ligados a metas de outro sonho e vão perder essa ligação. Continuar?`,
      )
    )
      return;
    void action
      .run(
        () => store.mutate((data) => setBoardDream(data, pageId, dreamId)),
        "Página ligada ao sonho.",
      )
      .then((ok) => {
        if (ok) setChoosing(false);
      });
  }
  function newPage() {
    void action
      .run(() =>
        store.mutate((data) => {
          const id = makeId();
          const last = data.pages.at(-1)?.paper ?? data.paper;
          data.pages.push({
            id,
            template: "free",
            cards: [],
            free_items: [],
            paper: { ...last, title: "", dreamId },
          });
          data.profile.active_page = id;
        }),
      )
      .then((ok) => {
        if (ok) location.hash = "#/mural";
      });
  }
  return (
    <div className="dream-mural">
      <Images size={17} aria-hidden="true" />
      {pages.length ? (
        <p>
          No mural:{" "}
          {pages.map((page, index) => (
            <span key={page.id ?? "first"}>
              {index > 0 && ", "}
              <button
                type="button"
                className="link-button"
                disabled={action.pending}
                onClick={() => open(page.id)}
              >
                {pageName(page.paper, page.number)}
              </button>
            </span>
          ))}
        </p>
      ) : !choosing ? (
        <p>
          <button
            type="button"
            className="link-button"
            onClick={() => setChoosing(true)}
          >
            Ligar uma página do mural a este sonho
          </button>
        </p>
      ) : (
        <div className="dream-mural-choose">
          <p>Qual página do mural é deste sonho?</p>
          <div className="inline-actions">
            {all.map((page) => (
              <button
                key={page.id ?? "first"}
                type="button"
                className="secondary"
                disabled={action.pending}
                onClick={() => link(page.id)}
              >
                {pageName(page.paper, page.number)}
              </button>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={action.pending}
              onClick={newPage}
            >
              <Plus size={16} /> Página nova
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setChoosing(false)}
            >
              Agora não
            </button>
          </div>
        </div>
      )}
      <Feedback action={action} />
    </div>
  );
}
