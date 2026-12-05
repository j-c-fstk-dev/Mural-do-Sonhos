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
  focusDream,
  removeDream,
  setGoalReached,
} from "../data/dreams";
import { NextStep } from "./NextStep";
import { formatDate } from "../data/dates";
import { useAction } from "../data/useAction";
import { useState } from "react";
import { Plus, Pencil, Trash2, Check, CalendarDays } from "lucide-react";
import {
  changeTask,
  localDate,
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
            ? "Editar meta pequena"
            : "Editar meta maior"
          : small
            ? "Nova meta pequena"
            : "Nova meta maior"
      }
      onClose={onClose}
    >
      {!goal && (
        <p className="small muted">
          {parent
            ? `Ela fica dentro de “${parent.title}”. É um resultado que dá para conferir em poucos dias ou semanas.`
            : "É uma etapa grande do seu sonho. Depois você pode dividir em metas pequenas."}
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
        <label>
          Como vou saber que consegui? <span className="muted">(opcional)</span>
          <textarea
            rows={2}
            maxLength={500}
            placeholder="Ex.: Registrar três sessões nesta semana."
            value={criterion}
            onChange={(event) => setCriterion(event.target.value)}
          />
        </label>
        <label>
          Até quando? <span className="muted">(opcional)</span>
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
export function TaskRow({
  store,
  task,
  onEdit,
  onDone,
}: ScreenProps & {
  task: Task;
  onEdit: (task: Task) => void;
  onDone?: (task: Task) => void;
}) {
  const action = useAction();
  async function remove() {
    if (!confirm("Apagar este passo e as mudanças dele?")) return;
    await action.run(() =>
      store.mutate((data) => {
        data.tasks = data.tasks.filter((row) => row.id !== task.id);
        data.events = data.events.filter((row) => row.task_id !== task.id);
      }),
    );
  }
  return (
    <div className={`task-row ${task.status === "done" ? "is-done" : ""}`}>
      <button
        className="task-check"
        disabled={action.pending}
        aria-label={
          task.status === "done"
            ? `Reabrir: ${task.title}`
            : `Concluir: ${task.title}`
        }
        aria-pressed={task.status === "done"}
        onClick={() =>
          void action
            .run(() =>
              store.mutate((data) =>
                changeTask(data, task.id, {
                  status: task.status === "done" ? "pending" : "done",
                }),
              ),
            )
            .then((ok) => {
              if (ok && task.status === "pending") onDone?.(task);
            })
        }
      >
        {task.status === "done" && <Check size={17} />}
      </button>
      <div className="task-body">
        <strong>{task.title}</strong>
        <span
          className={
            task.scheduled_on &&
            task.scheduled_on < localDate() &&
            task.status !== "done"
              ? "date-past"
              : ""
          }
        >
          <CalendarDays size={13} />
          {formatDate(task.scheduled_on)}
          {task.scheduled_on &&
          task.scheduled_on < localDate() &&
          task.status !== "done"
            ? " · pode replanejar"
            : ""}
        </span>
        {task.outcome && (
          <p className="small muted">Como foi: {task.outcome}</p>
        )}
        <Feedback action={action} />
      </div>
      <div className="row-tools">
        <button
          className="icon-button"
          aria-label={`Editar: ${task.title}`}
          onClick={() => onEdit(task)}
        >
          <Pencil size={16} />
        </button>
        <button
          className="icon-button"
          aria-label={`Excluir: ${task.title}`}
          disabled={action.pending}
          onClick={() => void remove()}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
export function Plan({
  store,
  newGoalDream,
  newGoalParent,
  previousGoalId,
}: ScreenProps & {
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
  const [taskEditor, setTaskEditor] = useState<Task | "new" | null>(null);
  const [parentId, setParentId] = useState(newGoalParent);
  const [previousId, setPreviousId] = useState(previousGoalId);
  const [reachedGoal, setReachedGoal] = useState<Goal | null>(null);
  const [defaultGoal, setDefaultGoal] = useState("");
  const [editingDream, setEditingDream] = useState<"edit" | "new" | null>(null);
  const [viewId, setViewId] = useState<string | null>(newGoalDream ?? null);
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
  function renderGoal(goal: Goal) {
    const children = goals.filter((item) => item.parent_goal_id === goal.id);
    const tasks = store.data.tasks.filter((task) => task.goal_id === goal.id);
    const done = tasks.filter((task) => task.status === "done").length;
    return (
      <section
        className="goal-card"
        id={`plan-goal-${goal.id}`}
        tabIndex={-1}
        key={goal.id}
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              {goal.parent_goal_id ? "Meta pequena" : "Meta maior"} ·{" "}
              {formatDate(goal.target_date)}
            </p>
            <h2>{goal.title}</h2>
          </div>
          <div className="row-tools">
            <button
              className="icon-button"
              aria-label={`Editar meta: ${goal.title}`}
              onClick={() => setGoalEditor(goal)}
            >
              <Pencil size={17} />
            </button>
            <button
              className="icon-button"
              aria-label={`Excluir meta: ${goal.title}`}
              onClick={() => void removeGoal(goal)}
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>
        {goal.success_criterion && (
          <p>
            <strong>Como vou saber que consegui?</strong>{" "}
            {goal.success_criterion}
          </p>
        )}
        {goal.parent_goal_id && !shown.archived && (
          <Routine store={store} goal={goal} />
        )}
        {goal.reached_at && <p role="status">Meta alcançada</p>}
        {tasks.length > 0 && (
          <p className="small muted">
            {done} de {tasks.length} passos feitos
          </p>
        )}
        {children.length > 0 && (
          <p className="small muted">
            {children.filter((child) => child.reached_at).length} de{" "}
            {children.length} metas pequenas alcançadas
          </p>
        )}
        {!goal.reached_at && children.length > 0 && (
          <p className="small muted">
            {children.every((child) => child.reached_at)
              ? "Todas as metas pequenas foram alcançadas. Se você conseguiu o resultado maior, confirme abaixo."
              : "Alcance as metas pequenas para poder confirmar a meta maior."}
          </p>
        )}
        {goal.obstacle && (
          <p className="obstacle">
            <strong>O que pode atrapalhar:</strong> {goal.obstacle}
            <br />
            <strong>O que posso fazer:</strong>{" "}
            {goal.alternative || "Ainda não escrevi uma ideia."}
          </p>
        )}
        <div>
          {tasks.map((task) => (
            <TaskRow
              store={store}
              task={task}
              key={task.id}
              onEdit={setTaskEditor}
              onDone={
                aiEnabled || !!goal.parent_goal_id ? setCompleted : undefined
              }
            />
          ))}
        </div>
        <div className="inline-actions">
          {!goal.parent_goal_id && (
            <button
              className="text-button"
              disabled={shown.archived || store.data.goals.length >= 100}
              onClick={() => {
                setPreviousId(undefined);
                setParentId(goal.id);
                setGoalEditor("new");
              }}
            >
              Adicionar meta pequena
            </button>
          )}
          <button
            className="text-button"
            disabled={
              shown.archived ||
              (!goal.reached_at && children.some((child) => !child.reached_at))
            }
            onClick={() =>
              void action
                .run(() =>
                  store.mutate((data) =>
                    setGoalReached(data, goal.id, !goal.reached_at),
                  ),
                )
                .then((ok) => {
                  if (ok && !goal.reached_at) setReachedGoal(goal);
                })
            }
          >
            {goal.reached_at
              ? "Reabrir meta"
              : goal.parent_goal_id
                ? "Alcancei esta meta"
                : "Alcancei a meta maior"}
          </button>
        </div>
        {children.length > 0 && (
          <div className="goal-list nested-goals">
            {children.map(renderGoal)}
          </div>
        )}
        {aiEnabled &&
          goal.parent_goal_id &&
          !tasks.length &&
          !goal.reached_at &&
          !shown.archived && (
            <p className="small muted">
              Em Adicionar passo, você pode pedir uma ideia à IA ou escrever seu
              primeiro passo.
            </p>
          )}
        <button
          className="text-button"
          disabled={shown.archived || store.data.tasks.length >= 2000}
          onClick={() => {
            setDefaultGoal(goal.id);
            setTaskEditor("new");
          }}
        >
          <Plus size={16} /> Adicionar passo
        </button>
      </section>
    );
  }
  return (
    <>
      <PageTitle eyebrow="MEU PLANO" title="Metas e passos">
        O sonho é o que você quer. As metas são as etapas até ele. Os passos são
        o que você faz em um dia.
      </PageTitle>
      {!starting && (
        <nav
          className="inline-actions plan-sections"
          aria-label="Seções de Metas e sonhos"
        >
          {[
            "Meu próximo passo",
            "Meus sonhos",
            "Minhas metas",
            "Meu progresso",
          ].map((section, i) => (
            <button
              className="secondary"
              key={section}
              onClick={() => {
                const target = document.getElementById(`plan-section-${i}`);
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: "start" });
              }}
            >
              {section}
            </button>
          ))}
          <button className="text-button" onClick={() => setShowTour(true)}>
            Ver tutorial
          </button>
        </nav>
      )}
      {!starting && (
        <section
          className="surface plan-section"
          id="plan-section-0"
          tabIndex={-1}
        >
          <h2>Meu próximo passo</h2>
          {nextStep ? (
            <p>{nextStep.title}</p>
          ) : (
            !sessionGoal && (
              <p>
                {shown.archived
                  ? "Este sonho está pausado."
                  : "Escolha uma meta e adicione um passo ou planeje sessões."}
              </p>
            )
          )}
          {sessionGoal && (
            <Routine
              key={sessionGoal.id}
              store={store}
              goal={sessionGoal}
              compact
            />
          )}
          {nextGoal && !shown.archived && (
            <button
              className="secondary"
              onClick={() => {
                const goal = document.getElementById(
                  `plan-goal-${nextGoal.id}`,
                );
                goal?.focus({ preventScroll: true });
                goal?.scrollIntoView({ block: "start" });
              }}
            >
              Abrir meta
            </button>
          )}
        </section>
      )}
      <section
        className="dream-banner plan-section"
        id="plan-section-1"
        tabIndex={-1}
        aria-label="Meus sonhos"
      >
        <span className="eyebrow">
          {starting ? "PRIMEIRO, O SONHO" : "MEUS SONHOS"}
        </span>
        <h2>{shown.description || "Qual é o seu sonho?"}</h2>
        {!shown.description && (
          <p>
            Escreva com as suas palavras o que você quer para a sua vida.
            Depois, você divide o sonho em metas e passos.
          </p>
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
                  {item.description || "Meu primeiro sonho"}
                  {item.archived ? " · Pausado" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="inline-actions">
          {shown.description || shown.archived ? (
            <button
              className="text-button"
              onClick={() => {
                setDream(shown.description);
                setEditingDream("edit");
              }}
            >
              <Pencil size={15} /> Editar meu sonho
            </button>
          ) : (
            <button
              onClick={() => {
                setDream("");
                setEditingDream("edit");
              }}
            >
              <Pencil size={17} /> Escrever meu sonho
            </button>
          )}
          {shown.description && (
            <button
              className="secondary"
              onClick={() => {
                setDream("");
                setEditingDream("new");
              }}
            >
              Novo sonho
            </button>
          )}
          {aiEnabled ? (
            <a
              href={
                shown.description && !shown.archived
                  ? `#/novo-sonho/${shown.id}`
                  : "#/novo-sonho"
              }
            >
              Me ajude a montar meu plano →
            </a>
          ) : (
            <a href="#/jornada">Ver perguntas sobre meu sonho →</a>
          )}
          {!shown.archived && shown.id !== focused.id && (
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() =>
                void action.run(() =>
                  store.mutate((data) => {
                    data.focus_dream_id = shown.id;
                  }),
                )
              }
            >
              Focar em Hoje
            </button>
          )}
          {(shown.description || shown.archived) && (
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() =>
                void action.run(() =>
                  store.mutate((data) => {
                    const target = allDreams(data).find(
                      (item) => item.id === shown.id,
                    );
                    if (target) target.archived = !target.archived;
                    if (target?.archived && data.focus_dream_id === shown.id)
                      data.focus_dream_id = null;
                  }),
                )
              }
            >
              {shown.archived ? "Retomar sonho" : "Pausar sonho"}
            </button>
          )}
          {shown.description && (
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() => {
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
        </div>
      </section>
      {starting && (
        <div className="plan-starting-note">
          <p className="muted">
            Depois de escrever o sonho, aparecem aqui as metas, os passos e o
            seu progresso.
          </p>
          <button className="text-button" onClick={() => setShowTour(true)}>
            Ver como funciona
          </button>
        </div>
      )}
      {!starting && (
        <>
          <div
            className="section-heading plan-section"
            id="plan-section-2"
            tabIndex={-1}
          >
            <h2>Minhas metas</h2>
            {goals.length > 0 && (
              <button
                onClick={() => {
                  setPreviousId(undefined);
                  setParentId(undefined);
                  setGoalEditor("new");
                }}
                disabled={shown.archived || store.data.goals.length >= 100}
              >
                <Plus size={17} /> Nova meta maior
              </button>
            )}
          </div>
          <Feedback action={action} />
          {!goals.length && !shown.archived && (
            <Empty title="Crie sua primeira meta maior">
              <p>
                Exemplo: se seu sonho é tocar violão, uma meta pode ser aprender
                uma música.
              </p>
              <button
                onClick={() => {
                  setPreviousId(undefined);
                  setParentId(undefined);
                  setGoalEditor("new");
                }}
              >
                Criar primeira meta
              </button>
            </Empty>
          )}
          <div className="goal-list">
            {goals.filter((goal) => !goal.parent_goal_id).map(renderGoal)}
          </div>
          <section
            className="surface plan-section"
            id="plan-section-3"
            tabIndex={-1}
          >
            <h2>Meu progresso</h2>
            {week.entries.length ? (
              <ul>
                {week.entries.map((entry, index) => (
                  <li key={index}>
                    {formatDate(entry.day)} · {entry.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                Os passos feitos, as sessões e as metas alcançadas aparecem
                aqui.
              </p>
            )}
            {shown.id === focused.id && (
              <div className="inline-actions">
                <a href="#/hoje">Relatório do dia</a>
                <a href="#/revisao">Relatório da semana</a>
              </div>
            )}
          </section>
        </>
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
            window.setTimeout(() => {
              const target = document.getElementById(`plan-section-${section}`);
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
        <Modal title="Meta alcançada!" onClose={() => setReachedGoal(null)}>
          <p>
            Você alcançou “{reachedGoal.title}”. Quer planejar o próximo degrau?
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
                ? "Criar próxima meta pequena"
                : "Criar próxima meta maior"}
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
