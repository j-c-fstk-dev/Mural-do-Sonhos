import { currentRoutine } from "../data/routines";
import { isDuplicateTask, stepContext, withAnswer } from "../data/goalProgress";
import { aiEnabled, suggest } from "../data/dreamAi";
import { useState } from "react";
import { AiWorking } from "../components/AiWorking";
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
  // The AI can also say the goal looks reached, or ask one question first.
  const [reached, setReached] = useState<string | null>(null);
  const [question, setQuestion] = useState<{
    question: string;
    ideas: string[];
  } | null>(null);
  const [answer, setAnswer] = useState("");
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
  function writeOutcome(data: typeof store.data, note = outcome) {
    const entry = data.tasks.find(
      (item) => item.id === task.id && item.status === "done",
    );
    if (!entry) throw new Error("O passo precisa estar marcado como feito.");
    entry.outcome = note.trim();
  }
  // Saves the note, then asks for the next step. After the person answers a
  // question, the AI must decide without asking again.
  function askAi(note: string, canAsk: boolean) {
    if (!goal || !dream) return;
    void action.run(async () => {
      await store.mutate((data) => writeOutcome(data, note));
      const result = await suggest({
        mode: "step",
        dream: dream.description || goal.title,
        goal: goal.title,
        completed: task.title,
        time: dream.available_time,
        allowed: canAsk ? ["step", "reached", "question"] : ["step", "reached"],
        context: stepContext(goal, store.data.tasks, task.id, note),
      });
      if (result.kind === "reached") return setReached(result.reason);
      if (result.kind === "question")
        return setQuestion({ question: result.question, ideas: result.ideas });
      if (result.kind !== "step")
        throw new Error("Tente pedir outra sugestão.");
      if (isDuplicateTask(result.step, goal.id, store.data.tasks))
        throw new Error(
          "A sugestão repetiu um passo do plano. Você pode criar outro passo.",
        );
      setSuggested(result.step);
    });
  }
  function answerQuestion(reply: string) {
    if (!question || !reply.trim()) return;
    const note = withAnswer(outcome, question.question, reply);
    setOutcome(note);
    setQuestion(null);
    setAnswer("");
    askAi(note, false);
  }
  function confirmReached() {
    if (!goal) return;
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
          setReached(null);
          setConfirmed(true);
        }
      });
  }

  return (
    <Modal
      title={
        confirmed
          ? goal.parent_goal_id
            ? "Etapa concluída!"
            : "Meta alcançada!"
          : "Passo feito!"
      }
      onClose={onClose}
    >
      <p>{confirmed ? goal.title : task.title}</p>
      <p>
        {confirmed
          ? "Quer planejar o próximo degrau?"
          : canConfirm
            ? `Você já ${goal.parent_goal_id ? "concluiu a etapa" : "alcançou a meta"} “${goal.title}”? Se ainda falta algo, acrescente outro passo.`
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
      {reached !== null && !confirmed && (
        <div className="ai-verdict" role="status">
          <p>
            <strong>
              {goal.parent_goal_id
                ? "Parece que você já concluiu esta etapa."
                : "Parece que você já alcançou esta meta."}
            </strong>
          </p>
          <p>{reached}</p>
          <p className="small muted">
            Confira com o seu critério. Se ainda falta algo, crie outro passo.
          </p>
          <div className="inline-actions">
            <button disabled={action.pending} onClick={confirmReached}>
              {goal.parent_goal_id
                ? "Sim, concluí esta etapa"
                : "Sim, alcancei esta meta"}
            </button>
            <button
              className="secondary"
              disabled={action.pending}
              onClick={() => setReached(null)}
            >
              Ainda não
            </button>
          </div>
        </div>
      )}
      {question !== null && (
        <form
          className="ai-verdict"
          onSubmit={(event) => {
            event.preventDefault();
            answerQuestion(answer);
          }}
        >
          <p>
            <strong>Antes de sugerir, uma pergunta:</strong> {question.question}
          </p>
          {question.ideas.length > 0 && (
            <div className="inline-actions">
              {question.ideas.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  className="secondary"
                  disabled={action.pending}
                  onClick={() => answerQuestion(idea)}
                >
                  {idea}
                </button>
              ))}
            </div>
          )}
          <label>
            {question.ideas.length ? "Ou escreva sua resposta" : "Sua resposta"}
            <input
              maxLength={200}
              value={answer}
              disabled={action.pending}
              onChange={(event) => setAnswer(event.target.value)}
            />
          </label>
          <button
            className="secondary"
            disabled={action.pending || !answer.trim()}
          >
            Responder
          </button>
          <p className="small muted">Sua resposta fica guardada em Como foi.</p>
        </form>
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
      <AiWorking />
      <div className="inline-actions">
        {aiEnabled &&
          !next &&
          !routine &&
          !goal.reached_at &&
          !confirmed &&
          !reached &&
          !question &&
          suggested === null && (
            <button
              className="secondary"
              disabled={action.pending}
              onClick={() => askAi(outcome, true)}
            >
              Sugerir próximo passo
            </button>
          )}
        {canConfirm && !confirmed && !reached && (
          <button disabled={action.pending} onClick={confirmReached}>
            {goal.parent_goal_id
              ? "Sim, concluí esta etapa"
              : "Sim, alcancei esta meta"}
          </button>
        )}
        {confirmed && parentReady && (
          <div>
            <p>
              Você concluiu todas as etapas de “{parent.title}”. Já alcançou
              essa meta?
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
                  "Meta alcançada.",
                )
              }
            >
              Sim, alcancei a meta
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
              {nextParentId ? "Criar próxima etapa" : "Criar próxima meta"}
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
