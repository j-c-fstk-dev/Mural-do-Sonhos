import { Celebrate } from "../components/Celebrate";
import { CalendarDays, Check, Clock, Lightbulb, Sparkles } from "lucide-react";
import { useState } from "react";
import { progressLimits } from "../../supabase/functions/_shared/progress";
import type { TrailStep } from "../../supabase/functions/_shared/trail";
import { AiWorking } from "../components/AiWorking";
import { Menu } from "../components/Menu";
import { SessionTime } from "../components/SessionTime";
import { SessionWeek } from "../components/Sessions";
import { DayTicks, PaceField } from "../components/StepDays";
import { Feedback, Modal, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { aiEnabled, suggest } from "../data/dreamAi";
import { allDreams } from "../data/dreams";
import {
  changeTask,
  doStep,
  localDate,
  markDays,
  markedToday,
  now,
  isSession,
  markSession,
  setStepPace,
  undoStep,
} from "../data/model";
import {
  doLabel,
  dreamTrail,
  moveStep,
  sessionText,
  stepTime,
} from "../data/trail";
import { useAction } from "../data/useAction";
import type { OpenSheet } from "./TrailSheets";

const basics = [
  "Separe o que você vai precisar.",
  "Comece pela parte mais fácil, por 5 minutos.",
  "Pare quando der. Um pedaço feito já conta.",
];

const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return localDate(date);
};

/** One step of the path: how to do it, tips, and "Já fiz". */
export function StepSheet({
  store,
  taskId,
  finished = false,
  open,
  onClose,
}: ScreenProps & {
  taskId: string;
  finished?: boolean;
  open: OpenSheet;
  onClose: () => void;
}) {
  const task = store.data.tasks.find((item) => item.id === taskId);
  const goal = store.data.goals.find((item) => item.id === task?.goal_id);
  const dream = allDreams(store.data).find(
    (item) => item.id === goal?.dream_id,
  );
  const [celebrate, setCelebrate] = useState(
    // A step of several days only has its party on the last one.
    finished && task?.status === "done",
  );
  const [outcome, setOutcome] = useState(task?.outcome ?? "");
  const [trouble, setTrouble] = useState("");
  const [smaller, setSmaller] = useState<TrailStep | null>(null);
  const action = useAction();
  if (!task || !goal || !dream) return null;
  const stage = dreamTrail(store.data, dream).stages.find(
    (item) => item.goal.id === goal.id,
  );
  const steps = stage?.steps ?? [];
  const position = steps.findIndex((item) => item.id === task.id) + 1;
  const done = task.status === "done";
  const write = (change: Partial<typeof task>) =>
    store.mutate((data) => {
      const found = data.tasks.find((item) => item.id === taskId);
      if (found) Object.assign(found, change, { updated_at: now() });
    });

  async function explain(hard: string) {
    const answer = await suggest({
      mode: "how",
      dream: dream!.description.slice(0, 800) || goal!.title,
      stage: goal!.title.slice(0, 500),
      step: task!.title,
      time: dream!.available_time,
      trouble: hard,
    });
    if (answer.kind !== "steps")
      throw new Error("A IA não respondeu agora. Tente de novo.");
    return answer.steps[0];
  }
  const parts = (step: TrailStep) => ({
    how: step.how,
    tip: step.tip,
    minutes: step.minutes ?? undefined,
  });

  if (celebrate) {
    const next = steps.find((item) => item.status === "pending");
    const close = (then?: () => void) =>
      void action
        .run(async () => {
          if (outcome.trim() !== (task.outcome ?? ""))
            await write({ outcome: outcome.trim() });
        })
        .then((ok) => {
          if (ok) (then ?? onClose)();
        });
    return (
      <Modal
        title="Passo feito!"
        className="step-sheet step-party"
        onClose={() => close()}
      >
        <Celebrate sound="step" pieces={14} />
        <span className="party-check" aria-hidden="true">
          <Check size={38} />
        </span>
        <p className="party-title">{task.title}</p>
        <label>
          Como foi? <span className="muted">(opcional)</span>
          <textarea
            rows={2}
            maxLength={progressLimits.outcome}
            placeholder="Ex.: Foi mais fácil do que eu pensava."
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
          />
        </label>
        <Feedback action={action} />
        {next ? (
          <>
            <p className="party-next">
              <span>Próximo passo</span>
              {next.title}
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                disabled={action.pending}
                onClick={() => close()}
              >
                Por hoje é isso
              </button>
              <button
                type="button"
                className="secondary"
                disabled={action.pending}
                onClick={() => close(() => open({ kind: "step", id: next.id }))}
              >
                Ver o próximo passo
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              Você fez todos os passos de “{goal.title}”. Vamos ver se você
              conquistou a etapa?
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                disabled={action.pending}
                onClick={() =>
                  close(() => open({ kind: "check", id: goal.id }))
                }
              >
                Conferir a etapa
              </button>
              <button
                type="button"
                className="text-button"
                disabled={action.pending}
                onClick={() => close()}
              >
                Agora não
              </button>
            </div>
          </>
        )}
      </Modal>
    );
  }

  const reopen = () =>
    void action.run(() => store.mutate((data) => undoStep(data, task.id)));
  const schedule = (day: string | null) =>
    void action.run(() =>
      store.mutate((data) =>
        changeTask(
          data,
          task.id,
          { scheduled_on: day },
          day ? `Data: ${formatDate(day)}` : "Sem data fixa",
        ),
      ),
    );
  const marked = task.day_checks?.length ?? 0;
  const today = markedToday(task);
  const session = isSession(task);
  // Marks a day, or the whole step, and has the party when it is over.
  const mark = (change: (data: typeof store.data) => void) => {
    let over = false;
    void action
      .run(() =>
        store.mutate((data) => {
          change(data);
          over =
            data.tasks.find((item) => item.id === taskId)?.status === "done";
        }),
      )
      .then((ok) => {
        if (ok && over) setCelebrate(true);
      });
  };
  return (
    <Modal title={task.title} className="step-sheet" onClose={onClose}>
      <div className="step-meta">
        <button
          type="button"
          className="link-button"
          onClick={() => open({ kind: "stage", id: goal.id })}
        >
          {stage ? `Etapa ${stage.number}: ` : ""}
          {goal.title}
        </button>
        <span>
          {session
            ? `Sessão · ${sessionText(task)}`
            : `Passo ${position} de ${steps.length}`}
        </span>
        {!session && stepTime(task) && (
          <span>
            <Clock size={14} aria-hidden="true" /> {stepTime(task)}
          </span>
        )}
        <Menu label="Opções do passo">
          {(close) => (
            <>
              <button
                type="button"
                onClick={() => {
                  close();
                  open({ kind: "editStep", id: task.id });
                }}
              >
                Editar passo
              </button>
              {!session && position > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    void action.run(() =>
                      store.mutate((data) => moveStep(data, task.id, -1)),
                    );
                  }}
                >
                  Fazer antes
                </button>
              )}
              {!session && position < steps.length && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    void action.run(() =>
                      store.mutate((data) => moveStep(data, task.id, 1)),
                    );
                  }}
                >
                  Fazer depois
                </button>
              )}
              {session && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    mark((data) =>
                      changeTask(data, task.id, { status: "done" }),
                    );
                  }}
                >
                  Encerrar sessão
                </button>
              )}
              <button
                type="button"
                className="danger"
                onClick={() => {
                  close();
                  if (!confirm("Apagar este passo e as mudanças dele?")) return;
                  onClose();
                  void store.mutate((data) => {
                    data.tasks = data.tasks.filter((row) => row.id !== task.id);
                    data.events = data.events.filter(
                      (row) => row.task_id !== task.id,
                    );
                  });
                }}
              >
                Apagar passo
              </button>
            </>
          )}
        </Menu>
      </div>
      {done && (
        <p className="step-done">
          <Check size={17} aria-hidden="true" /> Feito
          {task.completed_at &&
            ` em ${formatDate(localDate(new Date(task.completed_at)))}`}
          {task.outcome && <span>Como foi: {task.outcome}</span>}
        </p>
      )}
      {session && (
        <section className="step-days">
          <p>
            <strong>Esta semana</strong>
            {marked > 0 &&
              ` · ${marked} ${marked === 1 ? "vez" : "vezes"} no total`}
          </p>
          <SessionWeek
            task={task}
            disabled={action.pending || dream.archived}
            onMark={(day) => mark((data) => markSession(data, task.id, day))}
          />
        </section>
      )}
      {!!task.days && !done && (
        <section className="step-days">
          <p>
            <strong>
              {marked} de {task.days} dias
            </strong>
            {today
              ? marked < task.days && " · O de hoje já foi. Amanhã tem mais!"
              : marked > 0 && " · Continue de onde parou."}
          </p>
          <DayTicks
            days={task.days}
            done={marked}
            disabled={action.pending || dream.archived}
            onChange={(count) => mark((data) => markDays(data, task.id, count))}
          />
          <small>
            Toque no próximo número para marcar um dia, ou no último ✓ para
            desfazer.
          </small>
        </section>
      )}
      <h3>Como fazer</h3>
      <ol className="step-how">
        {(task.how?.length ? task.how : basics).map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ol>
      {task.tip && (
        <p className="step-tip">
          <Lightbulb size={18} aria-hidden="true" /> {task.tip}
        </p>
      )}
      {!done && !task.how?.length && aiEnabled && (
        <button
          type="button"
          className="secondary"
          disabled={action.pending}
          onClick={() =>
            void action.run(async () => write(parts(await explain(""))))
          }
        >
          <Sparkles size={16} /> Me explica este passo
        </button>
      )}
      {!done && !dream.archived && (
        <>
          <details className="step-hard">
            <summary>Está difícil?</summary>
            {dream.commitment?.plan_b && (
              <p>
                No seu compromisso, você combinou:{" "}
                <strong>{dream.commitment.plan_b}</strong>
              </p>
            )}
            {smaller ? (
              <div className="step-smaller">
                <p className="small muted">Que tal começar por este?</p>
                <strong>{smaller.title}</strong>
                <div className="inline-actions">
                  <button
                    type="button"
                    disabled={action.pending}
                    onClick={() =>
                      void action
                        .run(() =>
                          store.mutate((data) => {
                            changeTask(data, task.id, { title: smaller.title });
                            const found = data.tasks.find(
                              (item) => item.id === task.id,
                            )!;
                            Object.assign(found, parts(smaller));
                          }),
                        )
                        .then((ok) => {
                          if (ok) setSmaller(null);
                        })
                    }
                  >
                    Trocar por este
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setSmaller(null)}
                  >
                    Ficar com o meu
                  </button>
                </div>
              </div>
            ) : aiEnabled ? (
              <>
                <label>
                  O que está difícil?
                  <textarea
                    rows={2}
                    maxLength={800}
                    placeholder="Ex.: Não tenho tempo para tudo isso."
                    value={trouble}
                    onChange={(event) => setTrouble(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={!trouble.trim() || action.pending}
                  onClick={() =>
                    void action.run(async () =>
                      setSmaller(await explain(trouble.trim())),
                    )
                  }
                >
                  Pedir um passo menor
                </button>
              </>
            ) : (
              <p>
                Faça só um pedaço dele hoje, ou deixe o passo menor em Editar
                passo, no botão ⋯.
              </p>
            )}
          </details>
          <div className="step-day">
            <PaceField
              label="Dias para completar"
              value={task}
              from={(task.days ? marked : 0) + 1}
              disabled={action.pending}
              onChange={(pace) => {
                if (
                  marked > 0 &&
                  !pace.weekdays &&
                  (session || !pace.days) &&
                  !confirm("Mudar e apagar dias já marcados?")
                )
                  return;
                void action.run(() =>
                  store.mutate((data) => {
                    const found = data.tasks.find(
                      (item) => item.id === task.id,
                    );
                    if (!found) return;
                    setStepPace(found, pace);
                    found.updated_at = now();
                  }),
                );
              }}
            />
          </div>
          {session ? (
            <SessionTime
              value={task.time ?? ""}
              onChange={(time) =>
                void action.run(() => write({ time: time || undefined }))
              }
            />
          ) : (
            <div className="step-day">
              <CalendarDays size={17} aria-hidden="true" />
              <label>
                Dia
                <input
                  type="date"
                  value={task.scheduled_on ?? ""}
                  disabled={action.pending}
                  onChange={(event) => schedule(event.target.value || null)}
                />
              </label>
              {task.scheduled_on !== tomorrow() && (
                <button
                  type="button"
                  className="text-button"
                  disabled={action.pending}
                  onClick={() => schedule(tomorrow())}
                >
                  Deixar para amanhã
                </button>
              )}
            </div>
          )}
        </>
      )}
      <Feedback action={action} />
      <AiWorking />
      <div className="sheet-actions sheet-actions-stick">
        {done ? (
          <button
            type="button"
            className="secondary"
            disabled={action.pending || !!goal.reached_at}
            onClick={reopen}
          >
            Ainda não terminei este passo
          </button>
        ) : (
          <button
            type="button"
            className="done-button"
            disabled={action.pending || dream.archived || today}
            onClick={() => mark((data) => doStep(data, task.id))}
          >
            <Check size={19} /> {doLabel(task)}
          </button>
        )}
      </div>
    </Modal>
  );
}
