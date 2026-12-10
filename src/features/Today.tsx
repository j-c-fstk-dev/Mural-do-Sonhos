import { ProgressReport } from "./ProgressReport";
import { Routine } from "./Routine";
import { currentRoutine } from "../data/routines";
import { aiEnabled } from "../data/dreamAi";
import { focusDream } from "../data/dreams";
import { NextStep } from "./NextStep";
import { shareImage, shareMessage } from "../data/share";
import { FirstSteps } from "./FirstSteps";
import { firstStepsHidden } from "../data/firstSteps";
import { formatDate } from "../data/dates";
import { useAction } from "../data/useAction";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Images,
  Plus,
  Share2,
  Sparkles,
  Sprout,
} from "lucide-react";
import { dailyQuestion } from "../data/dailyQuestion";
import { REVEAL_KEY, useMuralPreview } from "../data/muralPreview";
import { changeTask, localDate, type Task } from "../data/model";
import { Feedback, PageTitle, type ScreenProps } from "../components/ui";
import { TaskEditor, TaskRow } from "./Plan";
import { GardenCard, PlantPicker } from "./Garden";
import { Plant, Pot } from "../components/GardenArt";
import { gardenState, plantGarden } from "../data/garden";

export function Today({
  store,
  showIntro,
}: ScreenProps & { showIntro?: () => void }) {
  const [date, setDate] = useState(localDate);
  const [edit, setEdit] = useState<Task | "new" | null>(null);
  const action = useAction();
  const share = useAction();
  const [completed, setCompleted] = useState<Task | null>(null);
  const [defaultGoal, setDefaultGoal] = useState<string>();
  useEffect(() => {
    const timer = setInterval(() => setDate(localDate()), 30000);
    const wake = () => setDate(localDate());
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  const dream = focusDream(store.data);
  const needsDream = !dream.description && !dream.archived;
  const focusGoals = new Set(
    store.data.goals
      .filter((goal) => goal.dream_id === dream.id && !dream.archived)
      .map((goal) => goal.id),
  );
  const pending = store.data.tasks.filter(
    (task) => focusGoals.has(task.goal_id) && task.status === "pending",
  );
  const due = pending
    .filter((task) => task.scheduled_on && task.scheduled_on <= date)
    .sort((a, b) => (a.scheduled_on || "").localeCompare(b.scheduled_on || ""));
  const unscheduled = pending.filter((task) => !task.scheduled_on);
  const next = due[0];
  const nextGoal = store.data.goals.find((goal) => goal.id === next?.goal_id);
  const mural = useMuralPreview(store.data, store.repository, dream.id);
  const [reveal, setReveal] = useState(
    () => sessionStorage.getItem(REVEAL_KEY) === "1",
  );
  // With no plant yet, the reveal waits for the person to choose one.
  const planted = !!store.data.garden.plant;
  const [picking, setPicking] = useState(false);
  const [stepsHidden, setStepsHidden] = useState(firstStepsHidden);
  useEffect(() => {
    if (!reveal) return;
    sessionStorage.removeItem(REVEAL_KEY);
    if (!planted) return;
    const timer = setTimeout(() => setReveal(false), 3200);
    return () => clearTimeout(timer);
  }, [reveal, planted]);
  const doneToday = store.data.tasks.filter(
    (task) =>
      task.status === "done" &&
      task.completed_at &&
      localDate(new Date(task.completed_at)) === date,
  );
  const stepChoices = unscheduled.map((task) => (
    <div className="pick-task" key={task.id}>
      <span>{task.title}</span>
      <button
        className="secondary"
        disabled={action.pending}
        onClick={() =>
          void action.run(
            () =>
              store.mutate((data) =>
                changeTask(
                  data,
                  task.id,
                  { scheduled_on: date },
                  "Escolhi para hoje.",
                ),
              ),
            "Passo escolhido para hoje.",
          )
        }
      >
        Escolher para hoje
      </button>
      <button
        className="icon-button"
        aria-label={`Editar: ${task.title}`}
        onClick={() => setEdit(task)}
      >
        ↗
      </button>
    </div>
  ));
  const wroteToday = store.data.diary.some((entry) => entry.day === date);
  const weekday = new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const muralPicture = mural.url ? (
    <a href="#/mural" className="home-mural" aria-label="Abrir meu mural">
      <img src={mural.url} alt="Meu mural dos sonhos" />
    </a>
  ) : null;

  // Someone who just arrived: only the two ways to start.
  if (!store.data.goals.length)
    return (
      <>
        <PageTitle eyebrow={weekday} title="Vamos começar?">
          Escreva sobre os seus sonhos, crie suas metas e os passos para chegar
          lá. A gente te ajuda, uma pergunta de cada vez.
        </PageTitle>
        <section className="start-card start-plan">
          <Compass size={30} aria-hidden="true" />
          <div>
            <h2>
              {dream.description ? "Continue o seu plano" : "Monte o seu plano"}
            </h2>
            <p>
              {dream.description
                ? `Seu sonho: “${dream.description}”. Agora vamos dividir em metas e passos pequenos.`
                : "Conte qual é o seu sonho. Depois, a gente divide em metas e em passos pequenos para você fazer no dia a dia."}
            </p>
          </div>
          <a href="#/jornada" className="button start-button">
            {dream.description ? "Continuar meu plano" : "Montar meus sonhos"}{" "}
            <ArrowRight size={19} />
          </a>
        </section>
        <section className="start-card start-mural">
          <Images size={28} aria-hidden="true" />
          <div>
            <h2>
              {mural.hasMural
                ? "Seu mural dos sonhos"
                : "Monte o seu mural dos sonhos"}
            </h2>
            <p>
              {mural.hasMural
                ? "Continue montando quando quiser. Ele vai aparecer aqui todo dia para te inspirar."
                : "Escolha fotos que lembram o que você quer viver. O app monta o mural para você, ou você monta do seu jeito."}
            </p>
          </div>
          {muralPicture}
          <a href="#/mural" className="button secondary start-button">
            {mural.hasMural ? "Continuar meu mural" : "Montar meu mural"}{" "}
            <ArrowRight size={19} />
          </a>
        </section>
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
      {reveal && (
        <div
          className={planted ? "home-reveal" : "home-reveal home-reveal-stay"}
          role="status"
          onClick={planted ? () => setReveal(false) : undefined}
        >
          {planted ? (
            <svg
              className="home-reveal-plant"
              viewBox="40 40 120 150"
              aria-hidden="true"
            >
              <Pot pot={store.data.garden.pot ?? "terracota"} x={100} y={130} />
              <g className="reveal-grow">
                <Plant
                  plant={store.data.garden.plant!}
                  stage={1}
                  x={100}
                  y={130}
                />
              </g>
            </svg>
          ) : (
            <div className="home-reveal-seed" aria-hidden="true">
              <span />
            </div>
          )}
          <h2>
            {planted ? "Seu sonho foi plantado!" : "Seu plano está pronto!"}
          </h2>
          <p>
            {planted
              ? "Cada passo faz ele crescer. Cuide dele todo dia."
              : "Agora escolha uma planta e um vaso. Ela vai crescer junto com o seu sonho."}
          </p>
          {planted ? (
            <button type="button" onClick={() => setReveal(false)}>
              Ver meu dia
            </button>
          ) : (
            <div className="inline-actions">
              <button type="button" onClick={() => setPicking(true)}>
                <Sprout size={17} /> Escolher minha planta
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => setReveal(false)}
              >
                Agora não
              </button>
            </div>
          )}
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
      <PageTitle eyebrow={weekday} title={dailyQuestion(date)}>
        Escolha um passo pequeno para chegar mais perto do seu sonho.
      </PageTitle>
      {!stepsHidden && (
        <FirstSteps
          data={store.data}
          hasMural={mural.hasMural}
          onPlant={() => setPicking(true)}
          onHide={() => setStepsHidden(true)}
        />
      )}
      {muralPicture ? (
        <section className="home-mural-card">
          {muralPicture}
          <div className="home-mural-caption">
            {dream.description && (
              <p>
                <span className="eyebrow">MEU SONHO</span> {dream.description}
              </p>
            )}
            <div className="home-mural-links">
              <button
                type="button"
                className="text-button"
                disabled={share.pending}
                onClick={() =>
                  void share.run(
                    async () =>
                      shareImage(
                        await (await fetch(mural.url)).blob(),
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
              <p>
                Escolha fotos que lembram o seu sonho. Ele vai aparecer aqui
                todo dia para te inspirar.
              </p>
            </div>
            <a href="#/mural" className="button secondary start-button">
              Montar meu mural <ArrowRight size={19} />
            </a>
          </section>
        )
      )}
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
      <div className="today-grid">
        <section className="today-focus" id="first-step">
          <span className="eyebrow">MEU PASSO DE HOJE</span>
          {next ? (
            <>
              <h2>{next.title}</h2>
              {nextGoal && (
                <p>Isso ajuda você a alcançar “{nextGoal.title}”.</p>
              )}
              {next.scheduled_on && next.scheduled_on < date && (
                <p className="small">
                  A data passou. Você pode marcar outro dia ou mudar o passo.
                </p>
              )}
              <div className="inline-actions">
                <button
                  disabled={action.pending}
                  onClick={() =>
                    void action
                      .run(
                        () =>
                          store.mutate((data) =>
                            changeTask(data, next.id, { status: "done" }),
                          ),
                        "Passo marcado como feito.",
                      )
                      .then((ok) => {
                        if (ok && (aiEnabled || nextGoal?.parent_goal_id))
                          setCompleted(next);
                      })
                  }
                >
                  <Check size={17} /> Fiz esse passo
                </button>
                <button className="secondary" onClick={() => setEdit(next)}>
                  Adaptar
                </button>
                <button
                  className="text-button"
                  disabled={action.pending}
                  onClick={() => {
                    const tomorrow = new Date();
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    void action.run(
                      () =>
                        store.mutate((data) =>
                          changeTask(
                            data,
                            next.id,
                            { scheduled_on: localDate(tomorrow) },
                            "Deixei para amanhã.",
                          ),
                        ),
                      "Passo marcado para amanhã.",
                    );
                  }}
                >
                  Deixar para amanhã
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>
                {needsDream
                  ? "Qual é o seu sonho?"
                  : !focusGoals.size
                    ? "Crie sua primeira meta"
                    : "Quer escolher um passo?"}
              </h2>
              <p>
                {needsDream
                  ? "Escreva o que você quer para a sua vida. Depois, você divide o sonho em metas e passos."
                  : !focusGoals.size
                    ? "Uma meta é uma etapa do seu sonho. Depois, você escolhe um passo pequeno para fazer hoje."
                    : doneToday.length
                      ? "Você já deu um passo. Pode escolher outro ou parar por hoje."
                      : "Escolha algo que você consiga fazer hoje."}
              </p>
              {needsDream ? (
                <a href="#/plano" className="button">
                  Escrever meu sonho
                </a>
              ) : !focusGoals.size ? (
                <a href="#/plano" className="button">
                  Criar minha primeira meta
                </a>
              ) : unscheduled.length ? (
                stepChoices
              ) : (
                <button onClick={() => setEdit("new")}>
                  <Plus size={17} /> Criar um passo
                </button>
              )}
            </>
          )}
          <Feedback action={action} />
        </section>
        <aside className="vision-peek">
          <span className="eyebrow">MEU SONHO</span>
          <p>{dream.description || "Escreva o seu sonho em Meus sonhos."}</p>
          <a href="#/plano" className="button secondary">
            Ver minhas metas →
          </a>
        </aside>
      </div>
      {due.length > 1 && (
        <section className="surface">
          <h2>Outros passos para hoje</h2>
          <p className="muted">Escolha o que quiser fazer.</p>
          {due.slice(1).map((task) => (
            <TaskRow
              key={task.id}
              store={store}
              task={task}
              onEdit={setEdit}
              onDone={
                aiEnabled ||
                store.data.goals.some(
                  (goal) => goal.id === task.goal_id && goal.parent_goal_id,
                )
                  ? setCompleted
                  : undefined
              }
            />
          ))}
        </section>
      )}
      {next && unscheduled.length > 0 && (
        <section className="surface">
          <h2>Passos sem data</h2>
          {stepChoices}
        </section>
      )}
      <GardenCard
        store={store}
        today={date}
        onPlanted={() => setReveal(true)}
      />
      <ProgressReport
        key={dream.id + date}
        store={store}
        dreamId={dream.id}
        start={date}
        end={date}
        period="day"
      />
      <section className="cards">
        <article className="card sage">
          <p className="eyebrow">MEU DIÁRIO</p>
          <h2>
            {wroteToday ? "Você já escreveu sobre hoje" : "Como foi o seu dia?"}
          </h2>
          <p>
            {wroteToday
              ? "Leia o seu diário e veja o resumo da semana."
              : "Guarde uma foto e algumas palavras sobre o seu dia."}
          </p>
          <a href="#/diario">
            {wroteToday ? "Ler meu diário" : "Escrever no diário"} →
          </a>
        </article>
        <article className="card peach">
          <p className="eyebrow">PASSOS DE HOJE</p>
          <h2>
            {!doneToday.length
              ? "Nenhum passo feito hoje ainda"
              : doneToday.length === 1
                ? "Você fez 1 passo hoje"
                : `Você fez ${doneToday.length} passos hoje`}
          </h2>
          <p>
            {doneToday.length
              ? "Cada passo faz o seu jardim crescer."
              : "Quando marcar um passo como feito, ele aparece aqui."}
          </p>
          <a href="#/historico">Ver tudo o que já fiz →</a>
        </article>
      </section>
      <p className="footer-note">{store.data.profile.intention}</p>
      <nav className="home-redo" aria-label="Mudar o plano">
        <p>Quer mudar alguma coisa no seu plano?</p>
        <a href="#/plano">Mudar meu sonho ou minhas metas</a>
        <a href="#/montar-plano/novo">Criar outro sonho</a>
        <a href="#/montar-plano">Refazer com o passo a passo</a>
        {showIntro && (
          <button type="button" className="link-button" onClick={showIntro}>
            Como funciona o Mural dos Sonhos?
          </button>
        )}
      </nav>
      {completed && (
        <NextStep
          store={store}
          task={completed}
          onClose={() => setCompleted(null)}
          onCreate={(goalId) => {
            setCompleted(null);
            setDefaultGoal(goalId);
            setEdit("new");
          }}
        />
      )}
      {edit && (
        <TaskEditor
          store={store}
          defaultGoal={defaultGoal}
          task={edit === "new" ? undefined : edit}
          onClose={() => {
            setDefaultGoal(undefined);
            setEdit(null);
          }}
        />
      )}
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
