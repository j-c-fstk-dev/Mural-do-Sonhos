import { SessionList } from "../components/Sessions";
import { ProgressReport } from "./ProgressReport";
import { Routine } from "./Routine";
import { currentRoutine } from "../data/routines";
import { focusDream } from "../data/dreams";
import { dreamTrail, doLabel, stepTime, todaySteps } from "../data/trail";
import { TrailProgress } from "../components/TrailProgress";
import { TrailSheets, type Sheet } from "./TrailSheets";
import { shareImage, shareMessage } from "../data/share";
import { FirstSteps } from "./FirstSteps";
import { ReminderInvite } from "./ReminderInvite";
import { firstStepsHidden } from "../data/firstSteps";
import { formatDate } from "../data/dates";
import { useAction } from "../data/useAction";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Images,
  Share2,
  Sparkles,
} from "lucide-react";
import { dailyQuestion } from "../data/dailyQuestion";
import { useMuralPreview } from "../data/muralPreview";
import { doStep, markedToday, localDate } from "../data/model";
import { Feedback, PageTitle, type ScreenProps } from "../components/ui";
import { MuralSheet } from "../components/MuralSheet";
import { GardenCard, PlantPicker } from "./Garden";
import { Plant, Pot } from "../components/GardenArt";
import { gardenState, plantGarden } from "../data/garden";

export function Today({
  store,
  showIntro,
  link,
}: ScreenProps & {
  showIntro?: () => void;
  /** The step a reminder asked about; done when "Já fiz" was tapped on it. */
  link?: { id: string; done: boolean };
}) {
  const [date, setDate] = useState(localDate);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const action = useAction();
  const share = useAction();
  useEffect(() => {
    const timer = setInterval(() => setDate(localDate()), 30000);
    const wake = () => setDate(localDate());
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  const opened = useRef<typeof link>(undefined);
  useEffect(() => {
    if (!link || opened.current === link) return;
    opened.current = link;
    // Reloading the page must not mark the step again.
    history.replaceState(null, "", "#/");
    const task = store.data.tasks.find((item) => item.id === link.id);
    if (!task) return;
    const mark = link.done && task.status === "pending" && !markedToday(task);
    void action
      .run(async () => {
        if (mark) await store.mutate((data) => doStep(data, task.id));
      })
      .then((ok) => {
        if (ok) setSheet({ kind: "step", id: task.id, done: mark });
      });
  }, [link, store, action]);
  const dream = focusDream(store.data);
  const trail = dreamTrail(store.data, dream);
  const focusGoals = new Set(
    store.data.goals
      .filter((goal) => goal.dream_id === dream.id && !dream.archived)
      .map((goal) => goal.id),
  );
  const steps = todaySteps(trail, date);
  const { later, next } = steps;
  const due = dream.archived ? [] : steps.due;
  const nextStage = trail.stages.find(
    (stage) => stage.goal.id === next?.goal_id,
  );
  const mural = useMuralPreview(store.data, store.repository, dream.id);
  const [reveal, setReveal] = useState(false);
  const [picking, setPicking] = useState(false);
  const [stepsHidden, setStepsHidden] = useState(firstStepsHidden);
  useEffect(() => {
    if (!reveal) return;
    const timer = setTimeout(() => setReveal(false), 3200);
    return () => clearTimeout(timer);
  }, [reveal]);
  const doneToday = store.data.tasks.filter(
    (task) =>
      markedToday(task) ||
      (task.status === "done" &&
        task.completed_at &&
        localDate(new Date(task.completed_at)) === date),
  );
  const wroteToday = store.data.diary.some((entry) => entry.day === date);
  const weekday = new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const muralPicture = mural.sheet ? (
    <div className="home-sheet">
      <MuralSheet data={mural.sheet} repository={store.repository} />
      <a href="#/mural" aria-label="Abrir meu mural" />
    </div>
  ) : mural.url ? (
    <a href="#/mural" className="home-mural" aria-label="Abrir meu mural">
      <img src={mural.url} alt="Meu mural dos sonhos" />
    </a>
  ) : null;

  // Someone who just arrived: the plan, the mural and the garden.
  if (!store.data.goals.length)
    return (
      <>
        <PageTitle eyebrow={weekday} title="Vamos começar?" />
        <section className="start-card start-plan">
          <Compass size={30} aria-hidden="true" />
          <div>
            <h2>
              {dream.description ? "Continue o seu plano" : "Monte o seu plano"}
            </h2>
            <p>
              {dream.description
                ? `“${dream.description}”. Agora, o caminho até ele.`
                : "Conte o seu sonho e receba o caminho inteiro, em passos pequenos."}
            </p>
          </div>
          <a href="#/jornada" className="button start-button">
            {dream.description ? "Continuar meu plano" : "Começar meu plano"}{" "}
            <ArrowRight size={19} />
          </a>
        </section>
        {/* One main action: the plan. The mural is a quieter choice. */}
        <section className="start-card start-mural start-quiet">
          <Images size={22} aria-hidden="true" />
          <div>
            <h2>
              {mural.hasMural
                ? "Seu mural dos sonhos"
                : "Prefere começar pelas fotos?"}
            </h2>
            <p>
              {mural.hasMural
                ? "Ele aparece aqui todo dia para te inspirar."
                : "Monte um mural com imagens do que você quer viver."}
            </p>
          </div>
          {muralPicture}
          <a href="#/mural" className="button secondary start-button">
            {mural.hasMural ? "Continuar meu mural" : "Montar meu mural"}{" "}
            <ArrowRight size={19} />
          </a>
        </section>
        <GardenCard store={store} today={date} quiet />
        {showIntro && (
          <button
            type="button"
            className="text-button home-how"
            onClick={showIntro}
          >
            <Sparkles size={16} /> Como funciona o Mural dos Sonhos?
          </button>
        )}
      </>
    );

  return (
    <>
      {reveal && store.data.garden.plant && (
        <div
          className="home-reveal"
          role="status"
          onClick={() => setReveal(false)}
        >
          <svg
            className="home-reveal-plant"
            viewBox="40 40 120 150"
            aria-hidden="true"
          >
            <Pot pot={store.data.garden.pot ?? "terracota"} x={100} y={130} />
            <g className="reveal-grow">
              <Plant
                plant={store.data.garden.plant}
                stage={1}
                x={100}
                y={130}
              />
            </g>
          </svg>
          <h2>Seu sonho foi plantado!</h2>
          <p>Cada passo faz ele crescer. Cuide dele todo dia.</p>
          <button type="button" onClick={() => setReveal(false)}>
            Ver meu dia
          </button>
        </div>
      )}
      {picking && (
        <PlantPicker
          title="Plante o seu sonho"
          intro="Escolha a planta que vai crescer junto com o seu sonho."
          potChoices={gardenState(store.data, date).pots}
          onClose={() => setPicking(false)}
          onDone={(plant, pot) =>
            plantGarden(store, plant, pot, date).then(() => {
              setPicking(false);
              setReveal(true);
            })
          }
        />
      )}
      <PageTitle eyebrow={weekday} title={dailyQuestion(date)} />
      <section className="today-focus today-step" id="first-step">
        <div className="today-step-top">
          <span className="eyebrow">MEU PASSO DE HOJE</span>
          <a href="#/plano">Ver a trilha →</a>
        </div>
        {dream.archived || dream.achieved_at || !trail.stages.length ? (
          <>
            <h2>{dream.description || "Qual é o seu sonho?"}</h2>
            <p>
              {dream.archived
                ? "Este sonho está pausado."
                : dream.achieved_at
                  ? "Sonho realizado! Que tal começar outro?"
                  : "Monte o caminho para saber o que fazer hoje."}
            </p>
            <a
              className="button"
              href={
                dream.archived
                  ? "#/plano"
                  : dream.achieved_at
                    ? "#/novo-sonho"
                    : "#/jornada"
              }
            >
              {dream.archived
                ? "Abrir meus sonhos"
                : dream.achieved_at
                  ? "Novo sonho"
                  : "Montar o caminho"}
            </a>
          </>
        ) : next ? (
          <>
            <button
              type="button"
              className="today-step-open"
              onClick={() => setSheet({ kind: "step", id: next.id })}
            >
              <h2>{next.title}</h2>
              <span>
                {nextStage &&
                  `Etapa ${nextStage.number}: ${nextStage.goal.title}`}
                {stepTime(next) && ` · ${stepTime(next)}`}
              </span>
            </button>
            {next.scheduled_on && next.scheduled_on < date && (
              <p>Esse passo era para antes. Tudo bem, ainda dá tempo.</p>
            )}
            <div className="inline-actions">
              <button
                type="button"
                className="done-button"
                disabled={action.pending || markedToday(next)}
                onClick={() =>
                  void action
                    .run(() => store.mutate((data) => doStep(data, next.id)))
                    .then((ok) => {
                      if (ok)
                        setSheet({ kind: "step", id: next.id, done: true });
                    })
                }
              >
                <Check size={18} /> {doLabel(next)}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setSheet({ kind: "step", id: next.id })}
              >
                Como faço?
              </button>
            </div>
          </>
        ) : later ? (
          <>
            <h2>Por hoje é isso</h2>
            <p>
              {formatDate(later.scheduled_on)}: {later.title}
            </p>
            <button
              type="button"
              className="secondary"
              onClick={() => setSheet({ kind: "step", id: later.id })}
            >
              Fazer agora mesmo
            </button>
          </>
        ) : trail.stage ? (
          <>
            <h2>Você conquistou “{trail.stage.goal.title}”?</h2>
            <p>Você chegou ao fim da etapa {trail.stage.number}.</p>
            <button
              type="button"
              onClick={() =>
                setSheet({ kind: "check", id: trail.stage!.goal.id })
              }
            >
              Conferir a etapa
            </button>
          </>
        ) : (
          <>
            <h2>Você conquistou todas as etapas!</h2>
            <a className="button" href="#/plano">
              Ver o meu sonho
            </a>
          </>
        )}
        <Feedback action={action} />
        {trail.stages.length > 0 && (
          <a href="#/plano" className="today-trail">
            <strong>{dream.description}</strong>
            <TrailProgress trail={trail} />
            <span>
              {trail.done} de {trail.total}{" "}
              {trail.total === 1 ? "passo" : "passos"} até o sonho
              {doneToday.length > 0 && ` · ${doneToday.length} hoje`}
            </span>
          </a>
        )}
      </section>
      <ReminderInvite />
      {!stepsHidden && (
        <FirstSteps
          data={store.data}
          hasMural={mural.hasMural}
          onPlant={() => setPicking(true)}
          onHide={() => setStepsHidden(true)}
        />
      )}
      <SessionList
        store={store}
        sessions={
          dream.archived ? [] : trail.stages.flatMap((stage) => stage.sessions)
        }
        onOpen={(id) => setSheet({ kind: "step", id })}
      />
      {store.data.goals
        .filter((goal) => focusGoals.has(goal.id) && currentRoutine(goal))
        .map((goal) => (
          <Routine
            key={goal.id}
            store={store}
            goal={goal}
            today={date}
            compact
          />
        ))}
      {due.length > 1 && (
        <section className="surface">
          <h2>Outros passos para hoje</h2>
          <ul className="today-others">
            {due.slice(1).map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSheet({ kind: "step", id: task.id })}
                >
                  {task.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <GardenCard
        store={store}
        today={date}
        onPlanted={() => setReveal(true)}
      />
      {muralPicture ? (
        <section className="home-mural-card">
          {muralPicture}
          <div className="home-mural-caption">
            <div className="home-mural-links">
              <button
                type="button"
                className="text-button"
                disabled={share.pending}
                onClick={() =>
                  void share.run(
                    async () =>
                      shareImage(
                        await mural.picture(),
                        "meu-mural-dos-sonhos.png",
                        "Esse é o meu mural dos sonhos ✨",
                      ),
                    shareMessage,
                  )
                }
              >
                <Share2 size={16} /> Compartilhar
              </button>
              <a href="#/mural">Abrir meu mural →</a>
            </div>
            <Feedback action={share} />
          </div>
        </section>
      ) : (
        !mural.hasMural &&
        stepsHidden && (
          <section className="start-card start-mural">
            <Images size={28} aria-hidden="true" />
            <div>
              <h2>Monte o seu mural dos sonhos</h2>
              <p>Fotos que lembram o seu sonho, todo dia aqui.</p>
            </div>
            <a href="#/mural" className="button secondary start-button">
              Montar meu mural <ArrowRight size={19} />
            </a>
          </section>
        )
      )}
      <ProgressReport
        key={dream.id + date}
        store={store}
        dreamId={dream.id}
        start={date}
        end={date}
        period="day"
        hideEmpty
      />
      <section className="home-diary sage">
        <div>
          <p className="eyebrow">MEU DIÁRIO</p>
          <h2>
            {wroteToday ? "Você já escreveu sobre hoje" : "Como foi o seu dia?"}
          </h2>
        </div>
        <a href="#/diario" className="button secondary">
          {wroteToday ? "Ler meu diário" : "Escrever no diário"}
        </a>
      </section>
      <p className="footer-note">{store.data.profile.intention}</p>
      <nav className="home-redo" aria-label="Mudar o plano">
        <a href="#/plano">Mudar meu sonho ou meu caminho</a>
        {showIntro && (
          <button type="button" className="link-button" onClick={showIntro}>
            Como funciona o Mural dos Sonhos?
          </button>
        )}
      </nav>
      <TrailSheets
        store={store}
        sheet={sheet}
        open={setSheet}
        onClose={() => setSheet(null)}
      />
    </>
  );
}
export function History({ store }: ScreenProps) {
  const labels = {
    completed: "Passo feito",
    reopened: "Passo a fazer",
    rescheduled: "Mudou de dia",
    adapted: "Passo mudou",
  };
  return (
    <>
      <PageTitle eyebrow="HISTÓRICO" title="O que já fiz">
        Veja os passos que você fez, mudou ou deixou para outro dia.
      </PageTitle>
      <div className="surface">
        {!store.data.events.length ? (
          <p>Seus passos vão aparecer aqui quando você fizer ou mudar algum.</p>
        ) : (
          <ol className="timeline">
            {store.data.events.map((event) => (
              <li key={event.id}>
                <span className="timeline-dot" />
                <div>
                  <span className="eyebrow">{labels[event.kind]}</span>
                  <h3>{event.title}</h3>
                  {event.detail && <p>{event.detail}</p>}
                  <time dateTime={event.created_at}>
                    {formatDate(localDate(new Date(event.created_at)))} ·{" "}
                    {new Date(event.created_at).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
