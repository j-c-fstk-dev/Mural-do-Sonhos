import { CheckCircle2, ChevronDown, Plus } from "lucide-react";
import { Menu } from "../components/Menu";
import type { ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { localDate, type Goal, type Task } from "../data/model";
import { currentRoutine, routineProgress } from "../data/routines";
import { Routine } from "./Routine";
import { TaskRow } from "./TaskRow";

export type GoalCardProps = ScreenProps & {
  goals: Goal[];
  archived: boolean;
  isOpen: (goal: Goal) => boolean;
  toggle: (goal: Goal) => void;
  onEdit: (goal: Goal) => void;
  onRemove: (goal: Goal) => void;
  onReached: (goal: Goal) => void;
  onAddSmallGoal: (goal: Goal) => void;
  onAddStep: (goal: Goal) => void;
  onEditTask: (task: Task) => void;
  onTaskDone: (task: Task, goal: Goal) => void;
  hint?: (goal: Goal) => string | null;
};

const dayOf = (stamp: string) => formatDate(localDate(new Date(stamp)));

/** A short line with how far the goal is: shown while the card is closed. */
function progressOf(goal: Goal, children: Goal[], tasks: Task[]) {
  if (goal.reached_at)
    return { text: `Alcançada em ${dayOf(goal.reached_at)}`, share: 1 };
  if (children.length) {
    const reached = children.filter((child) => child.reached_at).length;
    return {
      text: `${reached} de ${children.length} metas pequenas`,
      share: reached / children.length,
    };
  }
  const routine = currentRoutine(goal);
  if (routine) {
    const { done, total } = routineProgress(routine);
    return { text: `${done} de ${total} sessões`, share: done / total };
  }
  if (tasks.length) {
    const done = tasks.filter((task) => task.status === "done").length;
    return {
      text: `${done} de ${tasks.length} passos`,
      share: done / tasks.length,
    };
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
              ? "1 passo feito"
              : `${done.length} passos feitos`}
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

/**
 * A goal as a card that opens and closes. Closed, it shows the title, how far
 * it is and what comes next. Open, it shows the details and the steps.
 */
export function GoalCard(props: GoalCardProps & { goal: Goal }) {
  const { store, goal, goals, archived, isOpen, toggle } = props;
  const small = !!goal.parent_goal_id;
  const children = goals.filter((item) => item.parent_goal_id === goal.id);
  const tasks = store.data.tasks.filter((task) => task.goal_id === goal.id);
  const ids = new Set([goal.id, ...children.map((child) => child.id)]);
  const next = goal.reached_at
    ? undefined
    : store.data.tasks.find(
        (task) =>
          ids.has(task.goal_id) &&
          task.status === "pending" &&
          !goals.find((item) => item.id === task.goal_id)?.reached_at,
      );
  const progress = progressOf(goal, children, tasks);
  const open = isOpen(goal);
  const detailsId = `goal-details-${goal.id}`;
  const childrenOpen = children.filter((child) => !child.reached_at);
  const childrenReached = children.filter((child) => child.reached_at);
  const canConfirm =
    !goal.reached_at && children.every((child) => child.reached_at);
  const Heading = small ? "h4" : "h3";
  const hint = props.hint?.(goal);

  return (
    <section
      className={`goal-card ${small ? "goal-small" : "goal-big"} ${goal.reached_at ? "is-reached" : ""}`}
      id={`plan-goal-${goal.id}`}
      tabIndex={-1}
    >
      <div className="goal-summary">
        <div className="goal-summary-main">
          <p className="eyebrow">
            {small ? "Meta pequena" : "Meta maior"}
            {goal.target_date ? ` · até ${formatDate(goal.target_date)}` : ""}
          </p>
          <Heading className="goal-title">
            <button
              type="button"
              className="goal-toggle"
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => toggle(goal)}
            >
              {goal.reached_at && (
                <CheckCircle2
                  size={18}
                  aria-hidden="true"
                  className="goal-done-icon"
                />
              )}
              <span>{goal.title}</span>
              <ChevronDown
                size={18}
                aria-hidden="true"
                className="goal-chevron"
              />
            </button>
          </Heading>
          <p className="goal-meta">
            <span className="goal-progress" aria-hidden="true">
              <span style={{ width: `${Math.round(progress.share * 100)}%` }} />
            </span>
            {progress.text}
          </p>
          {next && !open && (
            <p className="goal-next">
              <strong>Próximo:</strong> {next.title}
            </p>
          )}
        </div>
        <Menu label={`Opções da meta: ${goal.title}`}>
          {(close) => (
            <>
              <button
                type="button"
                onClick={() => {
                  close();
                  props.onEdit(goal);
                }}
              >
                Editar meta
              </button>
              <button
                type="button"
                disabled={archived || (!goal.reached_at && !canConfirm)}
                onClick={() => {
                  close();
                  props.onReached(goal);
                }}
              >
                {goal.reached_at
                  ? "Reabrir meta"
                  : small
                    ? "Alcancei esta meta"
                    : "Alcancei a meta maior"}
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  close();
                  props.onRemove(goal);
                }}
              >
                Excluir meta
              </button>
            </>
          )}
        </Menu>
      </div>
      {open && (
        <div className="goal-details" id={detailsId}>
          {goal.success_criterion && (
            <p>
              <strong>Como vou saber que consegui?</strong>{" "}
              {goal.success_criterion}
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
          {small && !archived && !goal.reached_at && (
            <Routine store={store} goal={goal} />
          )}
          <GoalTasks
            store={store}
            goal={goal}
            tasks={tasks}
            onEditTask={props.onEditTask}
            onTaskDone={props.onTaskDone}
          />
          {hint && <p className="small muted">{hint}</p>}
          {childrenOpen.length > 0 && (
            <div className="goal-list nested-goals">
              {childrenOpen.map((child) => (
                <GoalCard {...props} goal={child} key={child.id} />
              ))}
            </div>
          )}
          {childrenReached.length > 0 && (
            <details className="reached-goals">
              <summary>
                Metas pequenas alcançadas ({childrenReached.length})
              </summary>
              <div className="goal-list nested-goals">
                {childrenReached.map((child) => (
                  <GoalCard {...props} goal={child} key={child.id} />
                ))}
              </div>
            </details>
          )}
          {!small && !goal.reached_at && children.length > 0 && (
            <p className="small muted">
              {canConfirm
                ? "Todas as metas pequenas foram alcançadas. Se você conseguiu o resultado maior, confirme."
                : "Quando as metas pequenas forem alcançadas, você pode confirmar esta meta."}
            </p>
          )}
          <div className="inline-actions">
            {!goal.reached_at && canConfirm && children.length > 0 && (
              <button disabled={archived} onClick={() => props.onReached(goal)}>
                Alcancei a meta maior
              </button>
            )}
            {!goal.reached_at && small && tasks.length > 0 && !next && (
              <button
                className="secondary"
                disabled={archived}
                onClick={() => props.onReached(goal)}
              >
                Alcancei esta meta
              </button>
            )}
            {!small && !goal.reached_at && (
              <button
                className="text-button"
                disabled={archived || store.data.goals.length >= 100}
                onClick={() => props.onAddSmallGoal(goal)}
              >
                <Plus size={16} /> Adicionar meta pequena
              </button>
            )}
            {!goal.reached_at && (
              <button
                className="text-button"
                disabled={archived || store.data.tasks.length >= 2000}
                onClick={() => props.onAddStep(goal)}
              >
                <Plus size={16} /> Adicionar passo
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
