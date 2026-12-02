import { currentRoutine } from "../data/routines";
import { isDuplicateTask, stepContext } from "../data/goalProgress";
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
  const [outcome, setOutcome] = useState(task.outcome ?? "");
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
  const parent = store.data.goals.find(
    (item) => item.id === goal.parent_goal_id,
  );
  const nextParentId = parent?.reached_at ? "" : (goal.parent_goal_id ?? "");
  const parentReady =
    parent &&
    !parent.reached_at &&
    !store.data.goals.some(
      (item) => item.parent_goal_id === parent.id && !item.reached_at,
    );
  const routine = currentRoutine(goal);
  function writeOutcome(data: typeof store.data) {
    const entry = data.tasks.find(
      (item) => item.id === task.id && item.status === "done",
    );
    if (!entry) throw new Error("O passo precisa estar marcado como feito.");
    entry.outcome = outcome.trim();
  }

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
      {goal.success_criterion && !confirmed && (
        <p>
          <strong>Como vou saber que consegui?</strong> {goal.success_criterion}
        </p>
      )}
      {!confirmed && (
        <label>
          Como foi? <span className="muted">(opcional)</span>
          <textarea
            rows={2}
            maxLength={400}
            value={outcome}
            disabled={action.pending}
            placeholder="Ex.: Fiz 90 minutos. O celular me distraiu."
            onChange={(event) => setOutcome(event.target.value)}
          />
        </label>
      )}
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
                  if (isDuplicateTask(suggested, goal.id, data.tasks))
                    throw new Error("Esse passo já existe. Escolha outro.");
                  writeOutcome(data);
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
        {aiEnabled &&
          !next &&
          !routine &&
          !goal.reached_at &&
          !confirmed &&
          suggested === null && (
            <button
              className="secondary"
              disabled={action.pending}
              onClick={() =>
                void action.run(async () => {
                  await store.mutate(writeOutcome);
                  const answer = await suggest({
                    mode: "step",
                    dream: dream.description || goal.title,
                    goal: goal.title,
                    completed: task.title,
                    time: dream.available_time,
                    context: stepContext(
                      goal,
                      store.data.tasks,
                      task.id,
                      outcome,
                    ),
                  });
                  if (answer.kind === "step") {
                    if (isDuplicateTask(answer.step, goal.id, store.data.tasks))
                      throw new Error(
                        "A sugestão repetiu um passo do plano. Você pode criar outro passo.",
                      );
                    setSuggested(answer.step);
                  } else throw new Error("Tente pedir outra sugestão.");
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
                  store.mutate((data) => {
                    writeOutcome(data);
                    setGoalReached(data, goal.id, true);
                  }),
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
        {confirmed && parentReady && (
          <div>
            <p>
              Você alcançou todas as metas pequenas de “{parent.title}”. Já
              conseguiu o resultado maior?
            </p>
            <button
              type="button"
              className="secondary"
              disabled={action.pending}
              onClick={() =>
                void action.run(
                  () =>
                    store.mutate((data) =>
                      setGoalReached(data, parent.id, true),
                    ),
                  "Meta maior alcançada.",
                )
              }
            >
              Sim, alcancei a meta maior
            </button>
          </div>
        )}
        {confirmed ? (
          <>
            <a
              className="button secondary"
              href={`#/plano/nova-meta/${dream.id}/${nextParentId}/${parent?.reached_at ? parent.id : goal.id}`}
              onClick={onClose}
            >
              {nextParentId
                ? "Criar próxima meta pequena"
                : "Criar próxima meta maior"}
            </a>
            <a className="text-button" href="#/plano" onClick={onClose}>
              Ver meus sonhos
            </a>
          </>
        ) : (
          <>
            {!next && routine && (
              <a
                className="button secondary"
                href="#/hoje"
                onClick={(event) => {
                  event.preventDefault();
                  void action
                    .run(() =>
                      store.mutate((data) => {
                        writeOutcome(data);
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
                Ver sessões da rotina
              </a>
            )}
            {next && (
              <button
                className="secondary"
                disabled={action.pending}
                onClick={() => {
                  void action
                    .run(() =>
                      store.mutate((data) => {
                        writeOutcome(data);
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
              onClick={() =>
                void action
                  .run(() => store.mutate(writeOutcome))
                  .then((ok) => {
                    if (ok) onCreate(goal.id);
                  })
              }
            >
              Criar um passo
            </button>
          </>
        )}
        {!confirmed && outcome.trim() !== (task.outcome ?? "") && (
          <button
            className="text-button"
            disabled={action.pending}
            onClick={() =>
              void action
                .run(() => store.mutate(writeOutcome))
                .then((ok) => {
                  if (ok) onClose();
                })
            }
          >
            Salvar registro e sair
          </button>
        )}
        <button className="text-button" onClick={onClose}>
          Agora não
        </button>
      </div>
    </Modal>
  );
}
