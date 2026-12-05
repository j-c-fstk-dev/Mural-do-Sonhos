import { CalendarDays, Check, Pencil, Trash2 } from "lucide-react";
import { Feedback, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { changeTask, localDate, type Task } from "../data/model";
import { useAction } from "../data/useAction";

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
