import { Check, CheckCircle2, Plus } from "lucide-react";
import { Menu } from "../components/Menu";
import { Modal, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { localDate, type Goal, type Task } from "../data/model";
import { currentRoutine, routineProgress } from "../data/routines";
import { Routine, RoutinePlanner } from "./Routine";
import { TaskRow } from "./TaskRow";
import { useState, type ReactNode } from "react";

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
  extra,
}: {
  extra?: (close: () => void) => ReactNode;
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
          {extra?.(close)}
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

/**
 * Every step of a goal. With stages, a button for each stage at the top and
 * one stage at a time below, so the person can work on any of them.
 */
function GoalSheet(props: GoalCardProps & { goal: Goal; stages: Goal[] }) {
  const { store, goal, stages, archived, isOpen } = props;
  const tasks = store.data.tasks.filter((task) => task.goal_id === goal.id);
  const ids = new Set(stages.map((stage) => stage.id));
  const next = store.data.tasks.find(
    (task) =>
      ids.has(task.goal_id) &&
      task.status === "pending" &&
      !stages.find((stage) => stage.id === task.goal_id)?.reached_at,
  );
  // The stage of now: the one with the next step, or the first not done.
  const current =
    stages.find((stage) => stage.id === next?.goal_id) ??
    stages.find((stage) => !stage.reached_at) ??
    stages[0];
  const [chosen, setChosen] = useState<string | undefined>(
    () => stages.find((stage) => isOpen(stage))?.id ?? current?.id,
  );
  // A stage just added is the one shown.
  const [count, setCount] = useState(stages.length);
  if (stages.length !== count) {
    setCount(stages.length);
    if (stages.length > count) setChosen(stages.at(-1)?.id);
  }
  const shown = stages.find((stage) => stage.id === chosen) ?? current;
  const reached = stages.filter((stage) => stage.reached_at).length;
  const progress = stages.length
    ? goal.reached_at
      ? { text: `Alcançada em ${dayOf(goal.reached_at)}`, share: 1 }
      : {
          text: `${reached} de ${stages.length} etapas`,
          share: reached / stages.length,
        }
    : progressOf(goal, [], tasks);
  const canConfirm = !goal.reached_at && reached === stages.length;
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
      {(tasks.length > 0 || !stages.length) && (
        <div className="goal-own-steps">
          {stages.length > 0 && <p className="eyebrow">Passos da meta</p>}
          <StepList {...props} owner={goal} tasks={tasks} />
        </div>
      )}
      {stages.length > 0 && (
        <div className="stage-tabs" role="group" aria-label="Etapas">
          {stages.map((stage, index) => (
            <button
              type="button"
              key={stage.id}
              className="stage-tab"
              aria-pressed={stage.id === shown?.id}
              aria-label={`Etapa ${index + 1}: ${stage.title}${stage.reached_at ? " (concluída)" : ""}`}
              onClick={() => setChosen(stage.id)}
            >
              <strong>
                {stage.reached_at ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </strong>
              Etapa {index + 1}
            </button>
          ))}
          {!goal.reached_at && (
            <button
              type="button"
              className="stage-tab stage-tab-new"
              aria-label="Adicionar etapa"
              disabled={archived || store.data.goals.length >= 100}
              onClick={() => props.onAddSmallGoal(goal)}
            >
              <strong>
                <Plus size={16} aria-hidden="true" />
              </strong>
              Nova
            </button>
          )}
        </div>
      )}
      {shown && (
        <Stage
          {...props}
          goal={shown}
          key={shown.id}
          number={stages.indexOf(shown) + 1}
          now={shown.id === current?.id}
        />
      )}
      {!stages.length && !goal.reached_at && (
        <button
          className="text-button"
          disabled={archived || store.data.goals.length >= 100}
          onClick={() => props.onAddSmallGoal(goal)}
        >
          <Plus size={16} /> Adicionar etapa
        </button>
      )}
      {canConfirm && stages.length > 0 && (
        <button
          className="goal-confirm"
          disabled={archived}
          onClick={() => props.onReached(goal)}
        >
          Alcancei esta meta
        </button>
      )}
    </Modal>
  );
}

/** The steps of a goal or a stage, with a clear way to add the first one. */
function StepList(props: GoalCardProps & { owner: Goal; tasks: Task[] }) {
  const { store, owner, tasks, archived } = props;
  const hint = props.hint?.(owner);
  const canAdd = !owner.reached_at && !archived;
  const add = () => props.onAddStep(owner);
  if (!tasks.length && !owner.reached_at)
    return (
      <div className="stage-empty">
        <p>
          Ainda não tem passos.
          <br />
          Comece por uma coisa pequena.
        </p>
        <button
          disabled={!canAdd || store.data.tasks.length >= 2000}
          onClick={add}
        >
          <Plus size={16} aria-hidden="true" /> Adicionar passo
        </button>
        {hint && <p className="small muted">{hint}</p>}
      </div>
    );
  return (
    <>
      <GoalTasks
        store={store}
        goal={owner}
        tasks={tasks}
        onEditTask={props.onEditTask}
        onTaskDone={props.onTaskDone}
      />
      {canAdd && (
        <button
          className="text-button"
          disabled={store.data.tasks.length >= 2000}
          onClick={add}
        >
          <Plus size={16} /> Adicionar passo
        </button>
      )}
    </>
  );
}

/** One stage in the sheet: its name, its menu and its steps. */
function Stage(
  props: GoalCardProps & { goal: Goal; number: number; now: boolean },
) {
  const { store, goal, archived, number, now } = props;
  const [planning, setPlanning] = useState(false);
  const tasks = store.data.tasks.filter((task) => task.goal_id === goal.id);
  const pending = tasks.some((task) => task.status === "pending");
  const hasRoutine = !!currentRoutine(goal);
  return (
    <section
      className={`goal-stage ${goal.reached_at ? "is-reached" : ""}`}
      id={`plan-goal-${goal.id}`}
      tabIndex={-1}
      aria-label={`Etapa: ${goal.title}`}
    >
      <p className="goal-stage-label">
        Etapa {number}
        {goal.reached_at ? " · concluída" : now ? " · agora" : ""}
      </p>
      <div className="goal-stage-head">
        <h3>{goal.title}</h3>
        <GoalMenu
          goal={goal}
          label={`Opções da etapa: ${goal.title}`}
          reachLabel="Concluí esta etapa"
          canReach={true}
          archived={archived}
          onEdit={props.onEdit}
          onReached={props.onReached}
          onRemove={props.onRemove}
          extra={
            !archived && !goal.reached_at && !hasRoutine
              ? (close) => (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setPlanning(true);
                    }}
                  >
                    Planejar sessões
                  </button>
                )
              : undefined
          }
        />
      </div>
      {hasRoutine && !goal.reached_at && (
        <p className="small muted">
          As sessões desta etapa ficam abaixo da meta.
        </p>
      )}
      <StepList {...props} owner={goal} tasks={tasks} />
      {!goal.reached_at && tasks.length > 0 && !pending && (
        <button
          className="secondary goal-confirm"
          disabled={archived}
          onClick={() => props.onReached(goal)}
        >
          Concluí esta etapa
        </button>
      )}
      {planning && (
        <RoutinePlanner
          store={store}
          goal={goal}
          today={localDate()}
          onClose={() => setPlanning(false)}
        />
      )}
    </section>
  );
}
