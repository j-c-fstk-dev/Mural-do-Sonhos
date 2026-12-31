import { Celebrate } from "../components/Celebrate";
import { Check, Sparkles, Repeat } from "lucide-react";
import { useState } from "react";
import type { Pace, TrailStep } from "../../supabase/functions/_shared/trail";
import { AiWorking } from "../components/AiWorking";
import { Menu } from "../components/Menu";
import { SessionTime } from "../components/SessionTime";
import { PaceField } from "../components/StepDays";
import { Feedback, Modal, Submit, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { aiEnabled, suggest } from "../data/dreamAi";
import { allDreams, setGoalReached } from "../data/dreams";
import { changeTask, localDate, now, setStepPace } from "../data/model";
import {
  addStage,
  addSteps,
  conquerStage,
  doneLines,
  dreamTrail,
  removeStages,
  sessionText,
} from "../data/trail";
import { currentRoutine } from "../data/routines";
import { useAction } from "../data/useAction";
import { Routine } from "./Routine";
import { StagePlant } from "./StagePlant";
import type { OpenSheet } from "./TrailSheets";

type SheetProps = ScreenProps & { open: OpenSheet; onClose: () => void };

function findStage(store: SheetProps["store"], goalId: string) {
  const goal = store.data.goals.find((item) => item.id === goalId);
  const dream = allDreams(store.data).find(
    (item) => item.id === goal?.dream_id,
  );
  const trail = dream && dreamTrail(store.data, dream);
  const stage = trail?.stages.find((item) => item.goal.id === goalId);
  return dream && trail && stage ? { dream, trail, stage } : null;
}

/** One stage: what it is about, all of its steps, and its sessions. */
export function StageSheet({
  store,
  goalId,
  open,
  onClose,
}: SheetProps & { goalId: string }) {
  const [planning, setPlanning] = useState(false);
  const action = useAction();
  const found = findStage(store, goalId);
  if (!found) return null;
  const { dream, stage } = found;
  const { goal } = stage;
  const reached = !!goal.reached_at;
  return (
    <Modal
      title={`Etapa ${stage.number}: ${goal.title}`}
      className="stage-sheet"
      onClose={onClose}
    >
      <div className="step-meta">
        <span>
          {reached
            ? `Conquistada em ${formatDate(localDate(new Date(goal.reached_at!)))}`
            : `${stage.done} de ${stage.steps.length} ${stage.steps.length === 1 ? "passo feito" : "passos feitos"}`}
        </span>
        <Menu label="Opções da etapa">
          {(close) => (
            <>
              <button
                type="button"
                onClick={() => {
                  close();
                  open({ kind: "editStage", id: goal.id });
                }}
              >
                Editar etapa
              </button>
              {!reached && !dream.archived && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    open({ kind: "newStep", goalId: goal.id });
                  }}
                >
                  Novo passo
                </button>
              )}
              {!reached && !currentRoutine(goal) && !dream.archived && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    setPlanning(true);
                  }}
                >
                  Planejar sessões
                </button>
              )}
              {reached && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    void action.run(() =>
                      store.mutate((data) =>
                        setGoalReached(data, goal.id, false),
                      ),
                    );
                  }}
                >
                  Reabrir etapa
                </button>
              )}
              <button
                type="button"
                className="danger"
                onClick={() => {
                  close();
                  if (
                    !confirm(
                      "Apagar esta etapa e todos os passos dela? As fotos vão ficar no mural.",
                    )
                  )
                    return;
                  onClose();
                  void store.mutate((data) => removeStages(data, [goal.id]));
                }}
              >
                Apagar etapa
              </button>
            </>
          )}
        </Menu>
      </div>
      {stage.parent && (
        <p className="small muted">Faz parte de “{stage.parent.title}”.</p>
      )}
      {goal.success_criterion && (
        <p className="stage-criterion">
          <strong>Como saber que consegui:</strong> {goal.success_criterion}
        </p>
      )}
      {goal.target_date && (
        <p className="small muted">Até {formatDate(goal.target_date)}</p>
      )}
      <ol className="stage-steps">
        {stage.steps.map((step, index) => (
          <li key={step.id} data-done={step.status === "done" || undefined}>
            <button
              type="button"
              onClick={() => open({ kind: "step", id: step.id })}
            >
              <span aria-hidden="true">
                {step.status === "done" ? <Check size={16} /> : index + 1}
              </span>
              {step.title}
              {step.status === "done" && (
                <span className="sr-only"> (feito)</span>
              )}
              {step.days && step.status !== "done" && (
                <small>
                  {step.day_checks?.length ?? 0} de {step.days} dias
                </small>
              )}
              {step.scheduled_on && step.status !== "done" && (
                <small>{formatDate(step.scheduled_on)}</small>
              )}
            </button>
          </li>
        ))}
      </ol>
      {stage.sessions.length > 0 && (
        <>
          <h3>Sessões</h3>
          <ul className="stage-steps stage-sessions">
            {stage.sessions.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => open({ kind: "step", id: task.id })}
                >
                  <span aria-hidden="true">
                    <Repeat size={15} />
                  </span>
                  <strong>{task.title}</strong>
                  <small>{sessionText(task)}</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {(currentRoutine(goal) || planning) && (
        <Routine store={store} goal={goal} startPlanning={planning} />
      )}
      <Feedback action={action} />
      {!reached && !dream.archived && (
        <div className="sheet-actions">
          <button
            type="button"
            className={
              stage.done < stage.steps.length ? "secondary" : undefined
            }
            onClick={() => open({ kind: "check", id: goal.id })}
          >
            Conferir a etapa
          </button>
        </div>
      )}
    </Modal>
  );
}

const choices = ["Sim", "Mais ou menos", "Ainda não"] as const;

/**
 * The end of a stage: a few questions tell whether it was conquered. If not,
 * new steps come from the answers, by the AI or by hand.
 */
export function StageCheck({
  store,
  goalId,
  open,
  onClose,
}: SheetProps & { goalId: string }) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [missing, setMissing] = useState("");
  const [ideas, setIdeas] = useState<TrailStep[] | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [own, setOwn] = useState("");
  const [won, setWon] = useState(false);
  const action = useAction();
  const found = findStage(store, goalId);
  if (!found) return null;
  const { dream, trail, stage } = found;
  const { goal } = stage;
  const questions = goal.checks?.length
    ? goal.checks
    : [
        goal.success_criterion
          ? `Isto já aconteceu? ${goal.success_criterion}`
          : `Você já conseguiu “${goal.title}”?`,
      ];
  const answered = questions.every((_, index) => answers[index]);
  const yes = answered && questions.every((_, i) => answers[i] === choices[0]);

  function conquer() {
    void action
      .run(() => store.mutate((data) => conquerStage(data, goal.id)))
      .then((ok) => {
        if (ok) setWon(true);
      });
  }
  function add(steps: (Partial<TrailStep> & { title: string })[]) {
    void action
      .run(() => store.mutate((data) => addSteps(data, goal.id, steps)))
      .then((ok) => {
        if (ok) onClose();
      });
  }

  if (won) {
    const next = trail.stage;
    return (
      <Modal
        title="Etapa conquistada!"
        className="stage-sheet step-party"
        onClose={onClose}
      >
        <Celebrate sound="stage" />
        <StagePlant store={store} number={stage.number} stage={5} />
        <p className="party-title">{goal.title}</p>
        {next ? (
          <>
            <p className="party-next">
              <span>Etapa {next.number}</span>
              {next.goal.title}
            </p>
            <div className="sheet-actions">
              <button type="button" onClick={onClose}>
                Seguir para a próxima etapa
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Você conquistou todas as etapas do seu caminho!</p>
            <div className="sheet-actions">
              <button type="button" onClick={onClose}>
                Ver o meu sonho
              </button>
            </div>
          </>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      title="Você conquistou esta etapa?"
      className="stage-sheet"
      onClose={onClose}
    >
      <p className="stage-check-name">{goal.title}</p>
      {questions.map((question, index) => (
        <fieldset
          key={index}
          className="stage-question"
          disabled={action.pending}
        >
          <legend>{question}</legend>
          <div>
            {choices.map((choice) => (
              <label key={choice}>
                <input
                  type="radio"
                  name={`check-${index}`}
                  checked={answers[index] === choice}
                  onChange={() => {
                    setAnswers({ ...answers, [index]: choice });
                    setIdeas(null);
                  }}
                />
                <span>{choice}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {yes && (
        <div className="sheet-actions">
          <button type="button" disabled={action.pending} onClick={conquer}>
            <Check size={18} /> Conquistei esta etapa
          </button>
        </div>
      )}
      {answered && !yes && (
        <>
          <p>Tudo bem. Faltam só mais alguns passos.</p>
          {aiEnabled && !ideas && (
            <>
              <label>
                O que ainda falta? <span className="muted">(opcional)</span>
                <textarea
                  rows={2}
                  maxLength={800}
                  placeholder="Ex.: Ainda não juntei todo o dinheiro."
                  value={missing}
                  onChange={(event) => setMissing(event.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={action.pending}
                onClick={() =>
                  void action.run(async () => {
                    const answer = await suggest({
                      mode: "more",
                      dream: dream.description.slice(0, 800) || goal.title,
                      stage: goal.title,
                      criterion: goal.success_criterion ?? "",
                      time: dream.available_time,
                      done: doneLines(stage.steps),
                      pending: stage.steps
                        .filter((step) => step.status === "pending")
                        .slice(0, 20)
                        .map((step) => step.title.slice(0, 200)),
                      answers: questions.map(
                        (question, i) => `${question} ${answers[i]}`,
                      ),
                      missing: missing.trim(),
                    });
                    if (answer.kind !== "steps")
                      throw new Error("Tente pedir outra sugestão.");
                    setIdeas(answer.steps);
                    setChosen(answer.steps.map((_, i) => i));
                  })
                }
              >
                <Sparkles size={17} /> Sugerir próximos passos
              </button>
            </>
          )}
          {ideas && (
            <fieldset className="stage-ideas" disabled={action.pending}>
              <legend>Escolha os passos que fazem sentido</legend>
              {ideas.map((step, index) => (
                <label key={index} className="check-label">
                  <input
                    type="checkbox"
                    checked={chosen.includes(index)}
                    onChange={() =>
                      setChosen(
                        chosen.includes(index)
                          ? chosen.filter((i) => i !== index)
                          : [...chosen, index],
                      )
                    }
                  />{" "}
                  {step.title}
                </label>
              ))}
              <button
                type="button"
                disabled={!chosen.length}
                onClick={() => add(ideas.filter((_, i) => chosen.includes(i)))}
              >
                Colocar na minha trilha
              </button>
            </fieldset>
          )}
          <form
            className="stage-own"
            onSubmit={(event) => {
              event.preventDefault();
              if (own.trim()) add([{ title: own.trim() }]);
            }}
          >
            <label>
              {aiEnabled ? "Ou escreva um passo" : "Qual é o próximo passo?"}
              <input
                maxLength={500}
                value={own}
                onChange={(event) => setOwn(event.target.value)}
              />
            </label>
            <button
              className="secondary"
              disabled={!own.trim() || action.pending}
            >
              Adicionar
            </button>
          </form>
        </>
      )}
      <Feedback action={action} />
      <AiWorking />
      <div className="commitment-end">
        <button
          type="button"
          className="text-button"
          onClick={() => open({ kind: "stage", id: goal.id })}
        >
          Ver a etapa
        </button>
        {!yes && (
          <button
            type="button"
            className="text-button"
            disabled={action.pending}
            onClick={conquer}
          >
            Já consegui, pode seguir
          </button>
        )}
      </div>
    </Modal>
  );
}

/**
 * Writes a stage: an existing one, or a new one when the path is over and the
 * dream did not come true yet. A new stage always comes with its first step.
 */
export function StageEditor({
  store,
  dreamId,
  goalId,
  onClose,
}: SheetProps & { dreamId?: string; goalId?: string }) {
  const goal = store.data.goals.find((item) => item.id === goalId);
  const dream = allDreams(store.data).find(
    (item) => item.id === (dreamId ?? goal?.dream_id),
  );
  const [title, setTitle] = useState(goal?.title ?? "");
  const [criterion, setCriterion] = useState(goal?.success_criterion ?? "");
  const [date, setDate] = useState(goal?.target_date ?? "");
  const [missing, setMissing] = useState("");
  const [step, setStep] = useState("");
  const action = useAction();
  if (!dream) return null;
  return (
    <Modal
      title={goal ? "Editar etapa" : "Falta mais uma etapa"}
      onClose={onClose}
    >
      {!goal && aiEnabled && (
        <div className="stage-ask">
          <label>
            O que ainda falta para o seu sonho?
            <textarea
              rows={2}
              maxLength={800}
              value={missing}
              onChange={(event) => setMissing(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!missing.trim() || action.pending}
            onClick={() =>
              void action
                .run(async () => {
                  const answer = await suggest({
                    mode: "stage",
                    dream: dream.description.slice(0, 800) || "Meu sonho",
                    finish: dream.finish,
                    time: dream.available_time,
                    stages: dreamTrail(store.data, dream)
                      .stages.slice(-30)
                      .map((stage) => stage.goal.title.slice(0, 300)),
                    missing: missing.trim(),
                  });
                  if (answer.kind !== "stage")
                    throw new Error("Tente pedir outra sugestão.");
                  await store.mutate(
                    (data) => void addStage(data, dream.id, answer.stage),
                  );
                })
                .then((ok) => {
                  if (ok) onClose();
                })
            }
          >
            <Sparkles size={17} /> Criar a etapa com a IA
          </button>
          <p className="small muted">Ou crie a etapa por sua conta:</p>
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run(() =>
              store.mutate((data) => {
                const found = goal
                  ? data.goals.find((item) => item.id === goal.id)
                  : addStage(data, dream.id, {
                      title: title.trim(),
                      steps: [
                        { title: step.trim(), how: [], tip: "", minutes: null },
                      ],
                    });
                if (!found) throw new Error("Etapa indisponível.");
                Object.assign(found, {
                  title: title.trim(),
                  success_criterion: criterion.trim(),
                  target_date: date || null,
                  updated_at: now(),
                });
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          O que você quer conseguir nesta etapa?
          <input
            required
            maxLength={500}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        {!goal && (
          <label>
            Qual é o primeiro passo?
            <input
              required
              maxLength={500}
              value={step}
              onChange={(event) => setStep(event.target.value)}
            />
          </label>
        )}
        <label>
          Como vou saber que consegui? <span className="muted">(opcional)</span>
          <textarea
            rows={2}
            maxLength={500}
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
        <Feedback action={action} />
        <AiWorking />
        <Submit pending={action.pending}>Salvar etapa</Submit>
      </form>
    </Modal>
  );
}

/** Writes a step: a new one at the end of its stage, or an existing one. */
export function StepEditor({
  store,
  goalId,
  taskId,
  onClose,
}: SheetProps & { goalId?: string; taskId?: string }) {
  const task = store.data.tasks.find((item) => item.id === taskId);
  const first = store.data.goals.find(
    (item) => item.id === (goalId ?? task?.goal_id),
  );
  const dream = allDreams(store.data).find(
    (item) => item.id === first?.dream_id,
  );
  const [title, setTitle] = useState(task?.title ?? "");
  const [how, setHow] = useState((task?.how ?? []).join("\n"));
  const [date, setDate] = useState(task?.scheduled_on ?? "");
  const [stageId, setStageId] = useState(first?.id ?? "");
  const [pace, setPace] = useState<Pace>({
    days: task?.days,
    weekdays: task?.weekdays,
  });
  const [time, setTime] = useState(task?.time ?? "");
  const action = useAction();
  if (!first || !dream) return null;
  const stages = dreamTrail(store.data, dream).stages.filter(
    ({ goal }) => !goal.reached_at || goal.id === first.id,
  );
  return (
    <Modal title={task ? "Editar passo" : "Novo passo"} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const lines = how
            .split("\n")
            .map((line) => line.trim().slice(0, 300))
            .filter(Boolean)
            .slice(0, 5);
          void action
            .run(() =>
              store.mutate((data) => {
                if (!task) {
                  addSteps(data, stageId, [
                    { title: title.trim(), how: lines, ...pace },
                  ]);
                  const added = data.tasks.at(-1)!;
                  if (!pace.weekdays) added.scheduled_on = date || null;
                  else if (time) added.time = time;
                  return;
                }
                if (
                  title.trim() !== task.title ||
                  (date || null) !== task.scheduled_on
                )
                  changeTask(
                    data,
                    task.id,
                    { title: title.trim(), scheduled_on: date || null },
                    date ? `Data: ${formatDate(date)}` : "Sem data fixa",
                  );
                const found = data.tasks.find((item) => item.id === task.id)!;
                found.goal_id = stageId;
                found.how = lines;
                setStepPace(found, pace);
                if (pace.weekdays) {
                  if (time) found.time = time;
                  else delete found.time;
                }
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
            required
            maxLength={500}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Como fazer <span className="muted">(opcional, uma por linha)</span>
          <textarea
            rows={3}
            maxLength={1500}
            value={how}
            onChange={(event) => setHow(event.target.value)}
          />
        </label>
        {task?.status !== "done" && (
          <PaceField
            label="Dias para completar"
            value={pace}
            from={(task?.days ? (task.day_checks?.length ?? 0) : 0) + 1}
            onChange={setPace}
          />
        )}
        {stages.length > 1 && (
          <label>
            Em qual etapa?
            <select
              value={stageId}
              onChange={(event) => setStageId(event.target.value)}
            >
              {stages.map(({ goal, number }) => (
                <option key={goal.id} value={goal.id}>
                  {number}. {goal.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {pace.weekdays ? (
          <SessionTime value={time} onChange={setTime} />
        ) : (
          <label>
            Quando? <span className="muted">(opcional)</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
        )}
        <Feedback action={action} />
        <Submit pending={action.pending}>Salvar passo</Submit>
      </form>
    </Modal>
  );
}
