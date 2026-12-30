import { Check, CheckCircle2, Plus } from "lucide-react";
import { Menu } from "../components/Menu";
import { Modal, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { localDate, type Goal, type Task } from "../data/model";
import { currentRoutine, routineProgress } from "../data/routines";
import { Routine } from "./Routine";
import { TaskRow } from "./TaskRow";

export type GoalCardProps = ScreenProps & {
  goals: Goal[];
  archived: boolean;
  /** Whether the goal's sheet with every step is open. */
  isOpen: (goal: Goal) => boolean;
  toggle: (goal: Goal) => void;
  onEdit: (goal: Goal) => void;
  onRemove: (goal: Goal) => void;
  onReached: (goal: Goal) => void;
  onAddSmallGoal: (goal: Goal) => void;
  onAddStep: (goal: Goal) => void;
  onEditTask: (task: Task) => void;
  onTaskDone: (task: Task, goal: Goal) => void;
  /** "Fiz!" on the card's next step. */
  onFinish: (task: Task) => void;
  hint?: (goal: Goal) => string | null;
};

const dayOf = (stamp: string) => formatDate(localDate(new Date(stamp)));

/** How far the goal is, counted in steps when it has any. */
function progressOf(goal: Goal, children: Goal[], tasks: Task[]) {
  if (goal.reached_at)
    return { text: `Alcançada em ${dayOf(goal.reached_at)}`, share: 1 };
  if (tasks.length) {
    const done = tasks.filter((task) => task.status === "done").length;
    return {
      text: `${done} de ${tasks.length} passos`,
      share: done / tasks.length,
    };
  }
  if (children.length) {
    const reached = children.filter((child) => child.reached_at).length;
    return {
      text: `${reached} de ${children.length} etapas`,
      share: reached / children.length,
    };
  }
  const routine = currentRoutine(goal);
  if (routine) {
    const { done, total } = routineProgress(routine);
    return { text: `${done} de ${total} sessões`, share: done / total };
  }
  return { text: "Sem passos ainda", share: 0 };
}

function GoalTasks({
  store,
  goal,
  tasks,
  onEditTask,
  onTaskDone,
}: Pick<GoalCardProps, "store" | "onEditTask" | "onTaskDone"> & {
  goal: Goal;
  tasks: Task[];
}) {
  const pending = tasks.filter((task) => task.status === "pending");
  const done = tasks.filter((task) => task.status === "done");
  return (
    <>
      {pending.map((task) => (
        <TaskRow
          store={store}
          task={task}
          key={task.id}
          onEdit={onEditTask}
          onDone={(item) => onTaskDone(item, goal)}
        />
      ))}
      {done.length > 0 && (
        <details className="done-tasks">
          <summary>
            {done.length === 1
              ? "Mostrar 1 passo feito"
              : `Mostrar ${done.length} passos feitos`}
          </summary>
          {done.map((task) => (
            <TaskRow
              store={store}
              task={task}
              key={task.id}
              onEdit={onEditTask}
            />
          ))}
        </details>
      )}
    </>
  );
}

function ProgressRing({ share, label }: { share: number; label: string }) {
  const length = 2 * Math.PI * 15;
  return (
    <svg
      className="goal-ring"
      viewBox="0 0 36 36"
      role="img"
      aria-label={label}
    >
      <circle cx="18" cy="18" r="15" className="goal-ring-track" />
      {share > 0 && (
        <circle
          cx="18"
          cy="18"
          r="15"
          className="goal-ring-fill"
          strokeDasharray={`${share * length} ${length}`}
          transform="rotate(-90 18 18)"
        />
      )}
      <text x="18" y="21.5" textAnchor="middle">
        {Math.round(share * 100)}%
      </text>
    </svg>
  );
}

function GoalMenu({
  goal,
  label,
  reachLabel,
  canReach,
  archived,
  onEdit,
  onReached,
  onRemove,
}: {
  goal: Goal;
  label: string;
  reachLabel: string;
  canReach: boolean;
  archived: boolean;
  onEdit: (goal: Goal) => void;
  onReached: (goal: Goal) => void;
  onRemove: (goal: Goal) => void;
}) {
  return (
    <Menu label={label}>
      {(close) => (
        <>
          <button
            type="button"
            onClick={() => {
              close();
              onEdit(goal);
            }}
          >
            Editar
          </button>
          <button
            type="button"
            disabled={archived || (!goal.reached_at && !canReach)}
            onClick={() => {
              close();
              onReached(goal);
            }}
          >
            {goal.reached_at ? "Reabrir" : reachLabel}
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              close();
              onRemove(goal);
            }}
          >
            Excluir
          </button>
        </>
      )}
    </Menu>
  );
}

/**
 * A goal as a short card: how far it is and the next step, with "Fiz!". "Ver
 * tudo" opens a sheet with every step as a list to tick, stage by stage.
 * Sessions get a card of their own under the goal.
 */
export function GoalCard(props: GoalCardProps & { goal: Goal }) {
  const { store, goal, goals, archived, isOpen, toggle } = props;
  const children = goals.filter((item) => item.parent_goal_id === goal.id);
  const ids = new Set([goal.id, ...children.map((child) => child.id)]);
  const allTasks = store.data.tasks.filter((task) => ids.has(task.goal_id));
  const next = goal.reached_at
    ? undefined
    : allTasks.find(
        (task) =>
          task.status === "pending" &&
          !goals.find((item) => item.id === task.goal_id)?.reached_at,
      );
  const stage =
    children.find((child) => child.id === next?.goal_id) ??
    (next ? undefined : children.find((child) => !child.reached_at));
  const progress = progressOf(goal, children, allTasks);
  const canConfirm =
    !goal.reached_at && children.every((child) => child.reached_at);
  const empty = !children.length && !allTasks.length && !currentRoutine(goal);
  const hint = props.hint?.(goal);
  const routines = goal.reached_at
    ? []
    : children.filter((child) => !child.reached_at && currentRoutine(child));
  const seeAll = (
    <button
      type="button"
      className="text-button"
      aria-haspopup="dialog"
      onClick={() => toggle(goal)}
    >
      Ver tudo
    </button>
  );

  return (
    <>
      <section
        className={`goal-card goal-big ${goal.reached_at ? "is-reached" : ""}`}
        id={`plan-goal-${goal.id}`}
        tabIndex={-1}
      >
        <div className="goal-summary">
          <ProgressRing share={progress.share} label={progress.text} />
          <div className="goal-summary-main">
            <h3 className="goal-title">
              {goal.reached_at && (
                <CheckCircle2
                  size={18}
                  aria-hidden="true"
                  className="goal-done-icon"
                />
              )}
              <span>{goal.title}</span>
            </h3>
            <p className="goal-meta">
              {stage ? `Etapa: ${stage.title}` : progress.text}
              {goal.target_date && !goal.reached_at
                ? ` · até ${formatDate(goal.target_date)}`
                : ""}
            </p>
          </div>
          <GoalMenu
            goal={goal}
            label={`Opções da meta: ${goal.title}`}
            reachLabel="Alcancei esta meta"
            canReach={canConfirm}
            archived={archived}
            onEdit={props.onEdit}
            onReached={props.onReached}
            onRemove={props.onRemove}
          />
        </div>
        {next ? (
          <div className="goal-next-box">
            <p className="goal-next-label">
              Próximo passo
              {next.scheduled_on ? ` · ${formatDate(next.scheduled_on)}` : ""}
            </p>
            <p className="goal-next-title">{next.title}</p>
            <div className="goal-next-actions">
              <button
                type="button"
                aria-label={`Fiz! ${next.title}`}
                disabled={archived}
                onClick={() => props.onFinish(next)}
              >
                <Check size={17} aria-hidden="true" /> Fiz!
              </button>
              {seeAll}
            </div>
          </div>
        ) : (
          <div className="goal-next-actions goal-plain-actions">
            {empty && !goal.reached_at && (
              <button
                type="button"
                disabled={archived || store.data.tasks.length >= 2000}
                onClick={() => props.onAddStep(goal)}
              >
                <Plus size={16} aria-hidden="true" /> Adicionar passo
              </button>
            )}
            {seeAll}
          </div>
        )}
        {hint && <p className="small muted">{hint}</p>}
        {isOpen(goal) && <GoalSheet {...props} stages={children} />}
      </section>
      {routines.map((child) => (
        <section
          className="goal-card routine-card"
          key={child.id}
          aria-label={`Sessões: ${child.title}`}
        >
          <Routine store={store} goal={child} />
        </section>
      ))}
    </>
  );
}

/** Every step of a goal as a list to tick, one stage under the other. */
function GoalSheet(props: GoalCardProps & { goal: Goal; stages: Goal[] }) {
  const { store, goal, stages, archived } = props;
  const tasks = store.data.tasks.filter((task) => task.goal_id === goal.id);
  const progress = progressOf(
    goal,
    stages,
    store.data.tasks.filter(
      (task) =>
        task.goal_id === goal.id ||
        stages.some((stage) => stage.id === task.goal_id),
    ),
  );
  const open = stages.filter((stage) => !stage.reached_at);
  const reached = stages.filter((stage) => stage.reached_at);
  const canConfirm =
    !goal.reached_at && stages.every((stage) => stage.reached_at);
  return (
    <Modal
      title={goal.title}
      className="goal-sheet"
      onClose={() => props.toggle(goal)}
    >
      <p className="goal-meta goal-sheet-progress">
        <span className="goal-progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress.share * 100)}%` }} />
        </span>
        {progress.text}
      </p>
      {goal.success_criterion && (
        <p className="small">
          <strong>Como vou saber que consegui?</strong> {goal.success_criterion}
        </p>
      )}
      {goal.obstacle && (
        <p className="obstacle small">
          <strong>O que pode atrapalhar:</strong> {goal.obstacle}
          <br />
          <strong>O que posso fazer:</strong>{" "}
          {goal.alternative || "Ainda não escrevi uma ideia."}
        </p>
      )}
      {(tasks.length > 0 || !stages.length) && (
        <div className="goal-stage">
          <GoalTasks
            store={store}
            goal={goal}
            tasks={tasks}
            onEditTask={props.onEditTask}
            onTaskDone={props.onTaskDone}
          />
          {!goal.reached_at && !stages.length && (
            <button
              className="text-button"
              disabled={archived || store.data.tasks.length >= 2000}
              onClick={() => props.onAddStep(goal)}
            >
              <Plus size={16} /> Adicionar passo
            </button>
          )}
        </div>
      )}
      {open.map((stage) => (
        <Stage {...props} goal={stage} key={stage.id} />
      ))}
      {reached.length > 0 && (
        <details className="reached-goals">
          <summary>Etapas concluídas ({reached.length})</summary>
          {reached.map((stage) => (
            <Stage {...props} goal={stage} key={stage.id} />
          ))}
        </details>
      )}
      {!goal.reached_at && stages.length > 0 && (
        <p className="small muted">
          {canConfirm
            ? "Todas as etapas foram concluídas. Se você já alcançou esta meta, confirme."
            : "Quando todas as etapas forem concluídas, você pode confirmar esta meta."}
        </p>
      )}
      <div className="inline-actions goal-sheet-actions">
        {canConfirm && stages.length > 0 && (
          <button disabled={archived} onClick={() => props.onReached(goal)}>
            Alcancei esta meta
          </button>
        )}
        {!goal.reached_at && (
          <button
            className="text-button"
            disabled={archived || store.data.goals.length >= 100}
            onClick={() => props.onAddSmallGoal(goal)}
          >
            <Plus size={16} /> Adicionar etapa
          </button>
        )}
      </div>
    </Modal>
  );
}

/** One stage (a small goal) in the sheet: its name, menu and steps. */
function Stage(props: GoalCardProps & { goal: Goal }) {
  const { store, goal, archived } = props;
  const tasks = store.data.tasks.filter((task) => task.goal_id === goal.id);
  const pending = tasks.some((task) => task.status === "pending");
  const hint = props.hint?.(goal);
  return (
    <section
      className={`goal-stage ${goal.reached_at ? "is-reached" : ""}`}
      id={`plan-goal-${goal.id}`}
      tabIndex={-1}
      aria-label={`Etapa: ${goal.title}`}
    >
      <div className="goal-stage-head">
        <p>
          {goal.reached_at ? (
            <CheckCircle2
              size={16}
              aria-hidden="true"
              className="goal-done-icon"
            />
          ) : (
            "Etapa: "
          )}
          <strong>{goal.title}</strong>
        </p>
        <GoalMenu
          goal={goal}
          label={`Opções da etapa: ${goal.title}`}
          reachLabel="Concluí esta etapa"
          canReach={true}
          archived={archived}
          onEdit={props.onEdit}
          onReached={props.onReached}
          onRemove={props.onRemove}
        />
      </div>
      <GoalTasks
        store={store}
        goal={goal}
        tasks={tasks}
        onEditTask={props.onEditTask}
        onTaskDone={props.onTaskDone}
      />
      {hint && <p className="small muted">{hint}</p>}
      {!goal.reached_at && (
        <div className="inline-actions">
          <button
            className="text-button"
            disabled={archived || store.data.tasks.length >= 2000}
            onClick={() => props.onAddStep(goal)}
          >
            <Plus size={16} /> Adicionar passo
          </button>
          {!archived && !currentRoutine(goal) && (
            <Routine store={store} goal={goal} />
          )}
          {tasks.length > 0 && !pending && (
            <button
              className="secondary"
              disabled={archived}
              onClick={() => props.onReached(goal)}
            >
              Concluí esta etapa
            </button>
          )}
        </div>
      )}
    </section>
  );
}
