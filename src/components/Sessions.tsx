import { Check, Repeat } from "lucide-react";
import { localDate, marksOn, markSession, type Task } from "../data/model";
import { sessionText, sessionWeek } from "../data/trail";
import { useAction } from "../data/useAction";
import { Feedback, type ScreenProps } from "./ui";

/** The days of this week: which have the session, and which were done. */
export function SessionWeek({
  task,
  disabled,
  onMark,
}: {
  task: Task;
  disabled?: boolean;
  onMark: (day: string) => void;
}) {
  const today = localDate();
  return (
    <ol className="session-week">
      {sessionWeek(task, today).map(({ day, letter, name, planned, done }) => (
        <li key={day} data-today={day === today || undefined}>
          <span aria-hidden="true">{letter}</span>
          <button
            type="button"
            aria-pressed={done}
            aria-label={name}
            data-planned={planned || undefined}
            disabled={disabled || day > today}
            onClick={() => onMark(day)}
          >
            {done && <Check size={16} strokeWidth={3.4} aria-hidden="true" />}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** The steps that go on for good, each with one tap for today. */
export function SessionList({
  store,
  sessions,
  onOpen,
}: ScreenProps & { sessions: Task[]; onOpen: (id: string) => void }) {
  const action = useAction();
  const today = localDate();
  const weekday = new Date(`${today}T12:00:00`).getDay();
  if (!sessions.length) return null;
  return (
    <section className="surface session-list">
      <h2>Minhas sessões</h2>
      <ul>
        {sessions.map((task) => {
          const done = marksOn(task, today);
          return (
            <li key={task.id}>
              <button
                type="button"
                className="session-open"
                onClick={() => onOpen(task.id)}
              >
                <strong>{task.title}</strong>
                <small>
                  <Repeat size={13} aria-hidden="true" /> {sessionText(task)}
                </small>
              </button>
              {(done || task.weekdays!.includes(weekday)) && (
                <button
                  type="button"
                  className="session-check"
                  aria-pressed={done}
                  aria-label={`Feito hoje: ${task.title}`}
                  disabled={action.pending}
                  onClick={() =>
                    void action.run(() =>
                      store.mutate((data) => markSession(data, task.id, today)),
                    )
                  }
                >
                  <Check size={20} strokeWidth={3.2} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Feedback action={action} />
    </section>
  );
}
