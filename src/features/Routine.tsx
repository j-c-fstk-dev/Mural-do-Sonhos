import { Sparkles } from "lucide-react";
import { useState } from "react";
import { AiWorking } from "../components/AiWorking";
import { Feedback, Modal, type ScreenProps } from "../components/ui";
import { aiEnabled, suggest } from "../data/dreamAi";
import { formatDate } from "../data/dates";
import { localDate, type Goal, type RoutineCycle } from "../data/model";
import {
  currentRoutine,
  nextRoutineDay,
  nextRoutineDates,
  recordRoutine,
  routineCanReview,
  routineProgress,
  routineRequest,
  scheduleRoutine,
  spreadRoutineDays,
  type RoutineReview,
} from "../data/routines";
import { useAction } from "../data/useAction";

const labels = { done: "Feita", partial: "Parcial", skipped: "Não fiz" };

type Screen = "plan" | "record" | "review";

export function Routine({
  store,
  goal,
  today = localDate(),
  compact = false,
  startPlanning = false,
}: ScreenProps & {
  goal: Goal;
  today?: string;
  compact?: boolean;
  /** Opens the planner on mount, for a routine the person just asked for. */
  startPlanning?: boolean;
}) {
  const active = currentRoutine(goal);
  const [screen, setScreen] = useState<Screen | null>(
    startPlanning && !active ? "plan" : null,
  );
  const [nextReview, setNextReview] = useState<RoutineReview>();
  if (!active && compact) return null;
  const progress = active && routineProgress(active);
  const next = active?.days.find(
    (day) => !active.records.some((record) => record.day === day),
  );
  const due = active?.days.filter((day) => day <= today) ?? [];
  const canReview = !!active && routineCanReview(active, today);
  const label = active?.days.includes(today)
    ? "Registrar sessão de hoje"
    : "Registrar sessão";

  return (
    <section className="routine-panel" aria-label="Sessões recorrentes">
      {active && progress && (
        <>
          {/* The next session first; the rest waits behind a link. */}
          <p className="eyebrow">
            {compact ? "MINHA PRÓXIMA SESSÃO" : "PRÓXIMA SESSÃO"}
          </p>
          {next ? (
            <p className="routine-next">
              <strong>
                {next === today
                  ? "Hoje"
                  : next < today
                    ? `${formatDate(next)} (ficou para trás)`
                    : formatDate(next)}
              </strong>
              {active.time ? ` às ${active.time}` : ""} · {active.minutes} min
            </p>
          ) : (
            <p className="routine-next">
              <strong>Todas as sessões têm registro.</strong>
            </p>
          )}
          <p className="routine-what">
            {active.title}
            {compact && <span className="muted"> · {goal.title}</span>}
          </p>
          <p className="routine-count small muted" role="status">
            <progress
              value={progress.done}
              max={progress.total}
              aria-hidden="true"
            />
            {progress.done} de {progress.total} sessões feitas
          </p>
        </>
      )}
      <div className="inline-actions">
        {!compact && (
          <button
            className="text-button"
            onClick={() => {
              setNextReview(undefined);
              setScreen("plan");
            }}
          >
            {active ? "Editar sessões" : "Planejar sessões"}
          </button>
        )}
        {due.length > 0 && (
          <button onClick={() => setScreen("record")}>{label}</button>
        )}
        {canReview && (
          <button className="secondary" onClick={() => setScreen("review")}>
            Revisar período
          </button>
        )}
      </div>
      {active && (
        <details className="routine-all">
          <summary>Ver todas as sessões ({active.days.length})</summary>
          <ul className="routine-days">
            {active.days.map((day) => {
              const record = active.records.find((item) => item.day === day);
              return (
                <li key={day} data-next={day === next || undefined}>
                  {formatDate(day)} ·{" "}
                  {record
                    ? `${labels[record.status]}${record.minutes ? ` · ${record.minutes} min` : ""}`
                    : "Sem registro"}
                  {!compact && record?.note ? ` · ${record.note}` : ""}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {!compact && (goal.routine_cycles?.length ?? 0) > 1 && (
        <details>
          <summary>Períodos anteriores</summary>
          {goal.routine_cycles?.slice(0, -1).map((cycle) => (
            <section key={cycle.id}>
              <p>
                <strong>{cycle.title}</strong> · {routineProgress(cycle).done}{" "}
                de {cycle.days.length} sessões feitas
              </p>
              <p className="small">
                {formatDate(cycle.days[0])} a {formatDate(cycle.days.at(-1)!)}
              </p>
              <ul>
                {cycle.records.map((record) => (
                  <li key={record.day}>
                    {formatDate(record.day)} · {labels[record.status]} ·{" "}
                    {record.minutes} min{record.note ? ` · ${record.note}` : ""}
                  </li>
                ))}
              </ul>
              {cycle.review?.note && (
                <p className="small">Revisão: {cycle.review.note}</p>
              )}
            </section>
          ))}
        </details>
      )}
      {screen === "plan" && (
        <RoutinePlanner
          store={store}
          goal={goal}
          cycle={active}
          today={today}
          review={nextReview}
          onClose={() => setScreen(null)}
        />
      )}
      {screen === "record" && active && (
        <SessionRecorder
          store={store}
          goal={goal}
          cycle={active}
          today={today}
          due={due}
          onClose={() => setScreen(null)}
        />
      )}
      {screen === "review" && active && (
        <RoutineReviewDialog
          cycle={active}
          onClose={() => setScreen(null)}
          onChoose={(review) => {
            setNextReview(review);
            setScreen("plan");
          }}
        />
      )}
    </section>
  );
}

function RoutinePlanner({
  store,
  goal,
  cycle,
  today,
  review,
  onClose,
}: ScreenProps & {
  goal: Goal;
  cycle?: RoutineCycle;
  today: string;
  review?: RoutineReview;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(cycle?.title ?? "");
  const [minutes, setMinutes] = useState(String(cycle?.minutes ?? 30));
  const [time, setTime] = useState(cycle?.time ?? "");
  const [days, setDays] = useState(() =>
    cycle && review ? nextRoutineDates(cycle, today) : (cycle?.days ?? [today]),
  );
  const action = useAction();
  const ai = useAction();
  const [reason, setReason] = useState("");
  const min =
    cycle && review
      ? [today, nextRoutineDay(cycle.days.at(-1)!, 1)].sort().at(-1)!
      : today;
  function updateDays(index: number, value: string) {
    setDays((current) => current.map((day, i) => (i === index ? value : day)));
  }
  return (
    <Modal
      title={review ? "Planejar o próximo período" : "Planejar sessões"}
      onClose={onClose}
    >
      <p>
        {review?.decision === "increase"
          ? "Se couber na sua rotina, acrescente um dia ou aumente alguns minutos."
          : review?.decision === "adjust"
            ? "Mude os dias ou a duração para caber melhor na sua rotina."
            : "Escolha em quais dias vai fazer esta atividade."}
      </p>
      {aiEnabled && !cycle && (
        <>
          <button
            type="button"
            className="secondary"
            disabled={ai.pending || action.pending}
            onClick={() =>
              void ai.run(async () => {
                const result = await suggest(routineRequest(store.data, goal));
                if (result.kind !== "routine")
                  throw new Error(
                    "A IA não devolveu uma rotina. Tente de novo ou monte à mão.",
                  );
                const { routine } = result;
                setTitle(routine.title);
                setMinutes(String(routine.minutes));
                setDays(spreadRoutineDays(today, routine.perWeek));
                setReason(
                  `${routine.perWeek}× por semana, ${routine.minutes} min. ${routine.reason}`,
                );
              })
            }
          >
            <Sparkles size={16} aria-hidden="true" /> Sugerir com IA
          </button>
          <Feedback action={ai} />
          <AiWorking />
          {reason && (
            <p className="notice" aria-live="polite">
              {reason} Confira e ajuste antes de salvar.
            </p>
          )}
        </>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (new Set(days).size !== days.length) {
            void action.run(async () => {
              throw new Error("Escolha uma data diferente para cada sessão.");
            });
            return;
          }
          void action
            .run(() =>
              store.mutate((data) => {
                const target = data.goals.find((item) => item.id === goal.id);
                if (!target) throw new Error("Esta meta foi removida.");
                scheduleRoutine(
                  target,
                  {
                    title: title.trim(),
                    minutes: Number(minutes),
                    time: time || null,
                    days: [...days].sort(),
                  },
                  cycle?.id,
                  review,
                  today,
                );
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          Qual atividade você quer repetir?
          <input
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Minutos por sessão
          <input
            required
            type="number"
            min={1}
            max={1440}
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>
        <label>
          Horário (opcional)
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
          <span className="small muted">
            Com horário, os lembretes avisam 15 minutos antes de cada sessão.
          </span>
        </label>
        <fieldset>
          <legend>Dias escolhidos</legend>
          {days.map((day, index) => {
            const locked =
              !review && !!cycle?.records.some((record) => record.day === day);
            return (
              <div className="inline-actions" key={index}>
                <label>
                  Sessão {index + 1}
                  <input
                    type="date"
                    required
                    min={
                      !review && cycle?.days.includes(day) && day < min
                        ? day
                        : min
                    }
                    value={day}
                    readOnly={locked}
                    onChange={(event) => updateDays(index, event.target.value)}
                  />
                </label>
                {!locked && days.length > 1 && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      setDays((list) => list.filter((_, i) => i !== index))
                    }
                  >
                    Remover sessão {index + 1}
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="text-button"
            disabled={days.length >= 31}
            onClick={() => setDays((list) => [...list, ""])}
          >
            Adicionar dia
          </button>
        </fieldset>
        <Feedback action={action} />
        <button disabled={action.pending || !title.trim()}>
          Salvar sessões
        </button>
      </form>
    </Modal>
  );
}

function SessionRecorder({
  store,
  goal,
  cycle,
  today,
  due,
  onClose,
}: ScreenProps & {
  goal: Goal;
  cycle: RoutineCycle;
  today: string;
  due: string[];
  onClose: () => void;
}) {
  const [day, setDay] = useState(due.includes(today) ? today : due.at(-1)!);
  function forDay(value: string) {
    const saved = cycle.records.find((record) => record.day === value);
    return {
      status: saved?.status ?? "done",
      minutes: String(saved?.minutes ?? cycle.minutes),
      note: saved?.note ?? "",
    };
  }
  const [form, setForm] = useState(() => forDay(day));
  const action = useAction();
  return (
    <Modal title="Registrar sessão" onClose={onClose}>
      <p>{cycle.title}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run(() =>
              store.mutate((data) => {
                const target = data.goals.find((item) => item.id === goal.id);
                if (!target) throw new Error("Esta meta foi removida.");
                recordRoutine(
                  target,
                  cycle.id,
                  {
                    day,
                    status: form.status,
                    minutes:
                      form.status === "skipped" ? 0 : Number(form.minutes),
                    note: form.note.trim(),
                  },
                  today,
                );
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          Dia da sessão
          <select
            value={day}
            onChange={(event) => {
              setDay(event.target.value);
              setForm(forDay(event.target.value));
            }}
          >
            {due.map((value) => (
              <option key={value} value={value}>
                {formatDate(value)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Como foi?
          <select
            value={form.status}
            onChange={(event) =>
              setForm({
                ...form,
                status: event.target.value as typeof form.status,
              })
            }
          >
            <option value="done">Fiz o que combinei</option>
            <option value="partial">Fiz uma parte</option>
            <option value="skipped">Não fiz desta vez</option>
          </select>
        </label>
        {form.status !== "skipped" && (
          <label>
            Minutos feitos
            <input
              type="number"
              min={1}
              max={1440}
              required
              value={form.minutes}
              onChange={(event) =>
                setForm({ ...form, minutes: event.target.value })
              }
            />
          </label>
        )}
        <label>
          O que ajudou ou atrapalhou? <span className="muted">(opcional)</span>
          <textarea
            rows={2}
            maxLength={400}
            value={form.note}
            onChange={(event) => setForm({ ...form, note: event.target.value })}
          />
        </label>
        <Feedback action={action} />
        <button disabled={action.pending}>Salvar registro da sessão</button>
      </form>
    </Modal>
  );
}

function RoutineReviewDialog({
  cycle,
  onClose,
  onChoose,
}: {
  cycle: RoutineCycle;
  onClose: () => void;
  onChoose: (review: RoutineReview) => void;
}) {
  const [note, setNote] = useState("");
  const progress = routineProgress(cycle);
  return (
    <Modal title="Como foi o período?" onClose={onClose}>
      <p>
        {progress.done} de {progress.total} sessões feitas.{" "}
        {progress.registered}{" "}
        {progress.registered === 1 ? "dia com registro" : "dias com registro"}.
      </p>
      <p>
        O que faz sentido daqui para frente? Se o ritmo ficou pesado, você pode
        tentar menos dias ou sessões mais curtas.
      </p>
      <label>
        O que você quer levar para o próximo período?{" "}
        <span className="muted">(opcional)</span>
        <textarea
          rows={2}
          maxLength={400}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="inline-actions">
        <button
          onClick={() => onChoose({ decision: "keep", note: note.trim() })}
        >
          Manter
        </button>
        <button
          className="secondary"
          onClick={() => onChoose({ decision: "adjust", note: note.trim() })}
        >
          Ajustar
        </button>
        <button
          className="secondary"
          onClick={() => onChoose({ decision: "increase", note: note.trim() })}
        >
          Aumentar
        </button>
        <button className="text-button" onClick={onClose}>
          Agora não
        </button>
      </div>
    </Modal>
  );
}
