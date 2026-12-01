import { aiEnabled, suggest } from "../data/dreamAi";
import { useState } from "react";
import { Feedback, Modal, type ScreenProps } from "../components/ui";
import { allDreams, setGoalReached } from "../data/dreams";
import { changeTask, localDate, rowBase, type Task } from "../data/model";
import { useAction } from "../data/useAction";

export function NextStep({
  store,
  task,
  onClose,
  onCreate,
}: ScreenProps & {
  task: Task;
  onClose: () => void;
  onCreate: (goalId: string) => void;
}) {
  const goal = store.data.goals.find((item) => item.id === task.goal_id);
  const dream = allDreams(store.data).find(
    (item) => item.id === goal?.dream_id,
  );
  const next = store.data.tasks.find(
    (item) => item.goal_id === task.goal_id && item.status === "pending",
  );
  const [confirmed, setConfirmed] = useState(false);
  const canConfirm =
    !next &&
    !goal?.reached_at &&
    !store.data.goals.some(
      (item) => item.parent_goal_id === goal?.id && !item.reached_at,
    );
  const [suggested, setSuggested] = useState<string | null>(null);
  const action = useAction();
  if (!goal || !dream) return null;
  return (
    <Modal
      title={confirmed ? "Meta alcançada!" : "Passo feito!"}
      onClose={onClose}
    >
      <p>{confirmed ? goal.title : task.title}</p>
      <p>
        {confirmed
          ? "Quer planejar o próximo degrau?"
          : canConfirm
            ? `Você já alcançou “${goal.title}”? Se ainda falta algo, acrescente outra tarefa.`
            : "Quer escolher o que fazer agora?"}
      </p>
      {suggested !== null && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!suggested.trim()) return;
            void action
              .run(() =>
                store.mutate((data) => {
                  if (!data.goals.some((item) => item.id === goal.id))
                    throw new Error("Essa meta foi removida.");
                  data.tasks.push({
                    ...rowBase(),
                    goal_id: goal.id,
                    title: suggested.trim(),
                    scheduled_on: null,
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
            Sugestão de próximo passo
            <input
              required
              maxLength={500}
              value={suggested}
              onChange={(event) => setSuggested(event.target.value)}
            />
          </label>
          <button disabled={action.pending}>Salvar passo</button>
        </form>
      )}
      <Feedback action={action} />
      <div className="inline-actions">
        {aiEnabled && !confirmed && suggested === null && (
          <button
            className="secondary"
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                const answer = await suggest({
                  mode: "step",
                  dream: dream.description || goal.title,
                  goal: goal.title,
                  completed: task.title,
                  time: dream.available_time,
                });
                if (answer.kind === "step") setSuggested(answer.step);
                else throw new Error("Tente pedir outra sugestão.");
              })
            }
          >
            Sugerir próximo passo
          </button>
        )}
        {canConfirm && !confirmed && (
          <button
            disabled={action.pending}
            onClick={() =>
              void action
                .run(() =>
                  store.mutate((data) => setGoalReached(data, goal.id, true)),
                )
                .then((ok) => {
                  if (ok) {
                    setSuggested(null);
                    setConfirmed(true);
                  }
                })
            }
          >
            Sim, alcancei esta meta
          </button>
        )}
        {confirmed ? (
          <>
            <a
              className="button secondary"
              href={`#/plano/nova-meta/${dream.id}/${goal.parent_goal_id ?? ""}/${goal.id}`}
              onClick={onClose}
            >
              {goal.parent_goal_id
                ? "Criar próxima meta pequena"
                : "Criar próxima meta maior"}
            </a>
            <a className="text-button" href="#/plano" onClick={onClose}>
              Ver meus sonhos
            </a>
          </>
        ) : (
          <>
            {next && (
              <button
                className="secondary"
                disabled={action.pending}
                onClick={() => {
                  void action
                    .run(() =>
                      store.mutate((data) => {
                        changeTask(data, next.id, {
                          scheduled_on: localDate(),
                        });
                        data.focus_dream_id = dream.id;
                      }),
                    )
                    .then((ok) => {
                      if (ok) {
                        onClose();
                        location.hash = "/hoje";
                      }
                    });
                }}
              >
                Escolher para hoje: {next.title}
              </button>
            )}
            <button
              className="secondary"
              disabled={action.pending}
              onClick={() => onCreate(goal.id)}
            >
              Criar um passo
            </button>
          </>
        )}
        <button className="text-button" onClick={onClose}>
          Agora não
        </button>
      </div>
    </Modal>
  );
}
