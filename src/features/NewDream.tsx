import { Celebrate } from "../components/Celebrate";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  trailLimits,
  type TrailDraft,
  type TrailStage,
  type TrailStep,
} from "../../supabase/functions/_shared/trail";
import { Plant, Pot } from "../components/GardenArt";
import { PaceField } from "../components/StepDays";
import { Feedback, type ScreenProps } from "../components/ui";
import { aiEnabled, suggest } from "../data/dreamAi";
import { count } from "../data/metrics";
import { allDreams, setBoardDream } from "../data/dreams";
import { gardenState, plantGarden } from "../data/garden";
import {
  dreamTrail,
  readInterview,
  saveTrail,
  UNKNOWN,
  untouchedStages,
} from "../data/trail";
import { ReminderInvite } from "./ReminderInvite";
import { pathsFor, usePath } from "../data/pathBank";
import { pathDraft, type Path } from "../data/paths";
import { useAction } from "../data/useAction";
import { Commitment } from "./Commitment";
import { PlantPicker } from "./Garden";
import "./Trail.css";

// One short question at a time, with an example right under it. The order is
// the one the answers are kept in.
const questions: { ask: string; example: string; quick?: string[] }[] = [
  {
    ask: "Qual é o seu sonho?",
    example: "Ex.: Abrir uma loja de bolos na minha cidade.",
  },
  {
    ask: "Por que ele é importante para você?",
    example:
      "Ex.: Quero trabalhar com o que amo e ficar perto dos meus filhos.",
  },
  {
    ask: "O que você já tem ou já fez por ele?",
    example: "Ex.: Já faço bolos para a família e tenho um forno bom.",
  },
  {
    ask: "O que mais atrapalha hoje?",
    example: "Ex.: Tenho pouco dinheiro e não sei por onde começar.",
  },
  {
    ask: "Quanto tempo você consegue dar para ele?",
    example: "Escolha uma opção ou escreva do seu jeito.",
    quick: [
      "10 minutos por dia",
      "30 minutos por dia",
      "Algumas horas por semana",
      "Só no fim de semana",
    ],
  },
  {
    ask: "Como você vai saber que conseguiu?",
    example: "Ex.: Quando a loja estiver aberta e vendendo toda semana.",
  },
];

const emptyStep = (): TrailStep => ({
  title: "",
  how: [],
  tip: "",
  minutes: null,
});
const emptyStage = (): TrailStage => ({
  title: "",
  criterion: "",
  checks: [],
  steps: [emptyStep()],
});

/** Something to look at while the AI writes the whole path. */
function Preparing() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(
      () => setStage((value) => Math.min(value + 1, 4)),
      9000,
    );
    return () => window.clearInterval(timer);
  }, []);
  const texts = [
    "Lendo o que você contou…",
    "Dividindo o sonho em etapas…",
    "Escrevendo os passos de cada etapa…",
    "Juntando dicas para cada passo…",
    "Quase lá. Um sonho grande leva um pouco mais…",
  ];
  return (
    <section className="journey preparing" role="status">
      <svg viewBox="40 40 120 150" aria-hidden="true">
        <Pot pot="terracota" x={100} y={130} />
        <Plant plant="girassol" stage={stage + 1} x={100} y={130} />
      </svg>
      <h1>Preparando o seu caminho</h1>
      <p>{texts[stage]}</p>
      <p className="small muted">
        Pode levar até dois minutos. Deixe esta tela aberta.
      </p>
    </section>
  );
}

export function NewDream({
  store,
  dreamId,
  byHand = false,
  forPage,
}: ScreenProps & {
  dreamId?: string;
  byHand?: boolean;
  /** The page of the mural this dream came from (null is the first one). */
  forPage?: string | null;
}) {
  const key = dreamId ?? "new";
  const saved = store.data.ai_journeys[key];
  const target = allDreams(store.data).find((dream) => dream.id === dreamId);
  const withAi = aiEnabled && !byHand;
  const [answers, setAnswers] = useState<string[]>(() =>
    saved?.answers.length
      ? saved.answers
      : target
        ? [
            target.description.slice(0, 800),
            target.why,
            "",
            target.commitment?.obstacle ?? "",
            target.available_time,
            target.finish,
          ]
        : [],
  );
  const [index, setIndex] = useState(() =>
    saved ? Math.min(saved.answers.length, questions.length - 1) : 0,
  );
  const [question, setQuestion] = useState(saved?.question ?? "");
  const [ideas, setIdeas] = useState<string[]>(saved?.ideas ?? []);
  const [extra, setExtra] = useState(saved?.extra ?? "");
  const [draft, setDraft] = useState<TrailDraft | null>(saved?.trail ?? null);
  const [replace, setReplace] = useState(true);
  const [screen, setScreen] = useState<"plan" | "promise">("plan");
  const [sealed, setSealed] = useState<string | null>(null);
  // Who made the path on the screen, to count which kind people accept.
  const [origin, setOrigin] = useState("retomado");
  const [preparing, setPreparing] = useState(false);
  // The ready path closest to the dream, for when the AI does not answer.
  const [ready, setReady] = useState<Path | null>(null);
  const action = useAction();

  const reviewing = !!draft;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [index, screen, sealed, reviewing]);

  if (sealed) return <Sealed store={store} dreamId={sealed} />;
  if (dreamId && (!target || target.archived))
    return (
      <section className="journey">
        <h1>Sonho indisponível</h1>
        <a href="#/plano">Voltar para Meus sonhos</a>
      </section>
    );

  const old = target ? untouchedStages(store.data, target.id) : [];

  function keep(
    change: Partial<{
      answers: string[];
      question: string;
      ideas: string[];
      extra: string;
      trail: TrailDraft | null;
    }> = {},
  ) {
    return store.mutate((data) => {
      data.ai_journeys[key] = {
        answers,
        extra,
        ideas,
        question,
        choice: "",
        trail: draft,
        ...change,
      };
    });
  }

  function ask(values: string[], clarification: string, change = "") {
    setPreparing(true);
    if (change.trim()) count("ia_refez");
    void action
      .run(async () => {
        await keep({ answers: values, extra: clarification });
        const trail = target && dreamTrail(store.data, target);
        const interview = readInterview(values);
        const bases = await pathsFor(interview.dream, interview.finish, true);
        setReady(bases[0] ?? null);
        const answer = await suggest({
          mode: "trail",
          interview,
          bases: bases.map((path) => ({
            ...pathDraft(path, path.title),
            care: path.care,
          })),
          extra: clarification,
          change: change.trim(),
          done: (trail?.stages ?? [])
            .flatMap((stage) => stage.steps)
            .filter((step) => step.status === "done")
            .slice(-30)
            .map((step) => step.title.slice(0, 200)),
        });
        if (answer.kind === "question") {
          setQuestion(answer.question);
          setIdeas(answer.ideas);
          await keep({
            answers: values,
            question: answer.question,
            ideas: answer.ideas,
          });
        } else if (answer.kind === "trail") {
          setDraft(answer.trail);
          setOrigin(answer.trail.base ? "ia-com-banco" : "ia-livre");
          await keep({
            answers: values,
            extra: clarification,
            trail: answer.trail,
          });
        } else
          throw new Error("A resposta não trouxe um caminho. Tente de novo.");
      })
      .then(() => setPreparing(false));
  }

  function writeByHand(values = answers) {
    const next = {
      dream: values[0]?.trim() || target?.description || "",
      stages: [emptyStage()],
    };
    setAnswers(values);
    setDraft(next);
    setOrigin("a-mao");
    void action.run(() => keep({ answers: values, trail: next }));
    void pathsFor(next.dream, "", false).then((paths) =>
      setReady(paths[0] ?? null),
    );
  }

  function takeReady(path: Path) {
    const next = pathDraft(
      path,
      answers[0]?.trim() || target?.description || "",
    );
    setDraft(next);
    setOrigin("banco");
    void action.run(() => keep({ trail: next }));
  }

  if (preparing) return <Preparing />;

  if (draft && screen === "promise") {
    const told = readInterview(answers);
    return (
      <Commitment
        dream={draft.dream}
        why={told.why}
        obstacle={told.obstacle}
        planB={target?.commitment?.plan_b}
        time={told.time}
        onBack={() => setScreen("plan")}
        onSeal={(commitment) => {
          let id = "";
          return store
            .mutate((data) => {
              id = saveTrail(data, draft, {
                dreamId: target?.id,
                interview: told,
                commitment,
                replace: replace && old.length > 0,
              });
              if (forPage !== undefined) setBoardDream(data, forPage, id);
            })
            .then(() => {
              // The interview is over: its address goes to the dream, so a
              // reload doesn't start it again and the menu can open a new one.
              history.replaceState(history.state, "", `#/plano/sonho/${id}`);
              count("caminho_aceito", origin);
              setSealed(id);
            });
        }}
      />
    );
  }

  if (draft)
    return (
      <DraftTrail
        draft={draft}
        onChange={setDraft}
        canAsk={withAi && answers.length > 1}
        onAsk={(change) => ask(answers, extra, change)}
        oldStages={old.length}
        replace={replace}
        onReplace={setReplace}
        onBack={() => {
          setDraft(null);
          void action.run(() => keep({ trail: null }));
        }}
        onDone={(next) => {
          setDraft(next);
          void action
            .run(() => keep({ trail: next }))
            .then((ok) => {
              if (ok) setScreen("promise");
            });
        }}
        action={action}
        ready={ready}
        onReady={takeReady}
      />
    );

  const current = questions[index];
  const value = question ? extra : (answers[index] ?? "");
  const final = index === questions.length - 1;

  function next(text: string) {
    if (question) {
      const told = text.trim() || UNKNOWN;
      setExtra(told);
      ask(answers, told);
      return;
    }
    const values = Array.from(
      { length: Math.max(answers.length, index + 1) },
      (_, i) => (i === index ? text.trim() || UNKNOWN : (answers[i] ?? "")),
    );
    setAnswers(values);
    if (final) {
      if (withAi) ask(values, "");
      else writeByHand(values);
    } else
      // Only what was already asked is kept, so the person comes back here.
      void action
        .run(() => keep({ answers: values.slice(0, index + 1) }))
        .then((ok) => {
          if (ok) setIndex(index + 1);
        });
  }

  return (
    <section className="journey journey-ask">
      <div className="journey-top">
        <p className="eyebrow">
          {question
            ? "UMA ÚLTIMA PERGUNTA"
            : `PERGUNTA ${index + 1} DE ${questions.length}`}
        </p>
        <button
          type="button"
          className="text-button"
          disabled={action.pending}
          onClick={() =>
            void action
              .run(() => keep({ answers: answers.slice(0, index) }))
              .then((ok) => {
                if (ok) location.hash = "/plano";
              })
          }
        >
          Sair
        </button>
      </div>
      <progress
        max={questions.length}
        value={question ? questions.length : index + 1}
        aria-label="Perguntas respondidas"
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          next(value);
        }}
      >
        <label className="journey-question">
          <span>{question || current.ask}</span>
          {!question && (
            <small className="journey-example">{current.example}</small>
          )}
          <textarea
            key={question ? "extra" : index}
            disabled={action.pending}
            rows={3}
            maxLength={800}
            required={!question && index === 0}
            value={value}
            onChange={(event) => {
              const text = event.target.value;
              if (question) setExtra(text);
              else
                setAnswers((previous) => {
                  const values = [...previous];
                  while (values.length < index) values.push("");
                  values[index] = text;
                  return values;
                });
            }}
          />
        </label>
        {(question ? ideas : (current.quick ?? [])).length > 0 && (
          <div className="commitment-chips" role="group" aria-label="Sugestões">
            {(question ? ideas : current.quick!).map((idea) => (
              <button
                key={idea}
                type="button"
                aria-pressed={value === idea}
                disabled={action.pending}
                onClick={() => {
                  if (question) setExtra(idea);
                  else
                    setAnswers((previous) => {
                      const values = [...previous];
                      values[index] = idea;
                      return values;
                    });
                }}
              >
                {idea}
              </button>
            ))}
          </div>
        )}
        <div className="inline-actions journey-actions">
          {(index > 0 || question) && (
            <button
              type="button"
              className="secondary"
              disabled={action.pending}
              onClick={() => {
                if (question) setQuestion("");
                else setIndex(index - 1);
              }}
            >
              Voltar
            </button>
          )}
          {!question && index > 0 && !value.trim() && (
            <button
              type="button"
              className="text-button"
              disabled={action.pending}
              onClick={() => next(UNKNOWN)}
            >
              Ainda não sei
            </button>
          )}
          <button disabled={action.pending || (index === 0 && !value.trim())}>
            {final || question
              ? withAi
                ? "Criar meu caminho"
                : "Montar minhas etapas"
              : "Continuar"}
          </button>
        </div>
        <Feedback action={action} />
        {action.error && withAi && ready && (
          <ReadyPath path={ready} onUse={() => takeReady(ready)} />
        )}
        {action.error && withAi && (
          <button
            type="button"
            className="secondary"
            onClick={() => writeByHand()}
          >
            Montar à mão
          </button>
        )}
      </form>
      {withAi && (
        <p className="journey-note">
          Suas respostas vão para a IA só quando você pede o caminho.{" "}
          <button
            type="button"
            className="link-button"
            disabled={!answers[0]?.trim()}
            onClick={() => writeByHand()}
          >
            Prefiro montar sem a IA
          </button>
          <br />
          Às vezes a IA fica sobrecarregada. Se ela não responder, suas
          respostas ficam guardadas: é só tentar de novo.
        </p>
      )}
    </section>
  );
}

/** Offers a path of the bank, as it is. */
function ReadyPath({ path, onUse }: { path: Path; onUse: () => void }) {
  const steps = path.stages.reduce((sum, stage) => sum + stage.steps.length, 0);
  return (
    <div className="ready-path">
      <p>
        <strong>Temos um caminho pronto: {path.title}</strong>
        <br />
        <small>
          {path.stages.length} etapas e {steps} passos. Você pode mudar tudo
          depois.
        </small>
      </p>
      <button type="button" className="secondary" onClick={onUse}>
        Usar este caminho
      </button>
    </div>
  );
}

/** What the path is based on, and its warning, as written in the bank. */
function PathBasis({ id }: { id?: string }) {
  const found = usePath(id);
  if (!found) return null;
  return (
    <aside className="path-basis">
      {found.path.care && (
        <p>
          <strong>Cuidado:</strong> {found.path.care}
        </p>
      )}
      <details>
        <summary>De onde vem este caminho</summary>
        <p>
          Ele parte de um caminho pronto do Mural, “{found.path.title}”, feito
          com base em:
        </p>
        <ul>
          {found.sources.map((source) => (
            <li key={source.id}>
              {source.url ? (
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.name}
                </a>
              ) : (
                source.name
              )}
            </li>
          ))}
        </ul>
      </details>
    </aside>
  );
}

/** The whole path, to read, change and approve before the promise. */
function DraftTrail({
  draft,
  onChange,
  canAsk,
  onAsk,
  oldStages,
  replace,
  onReplace,
  onBack,
  onDone,
  action,
  ready: offer,
  onReady,
}: {
  draft: TrailDraft;
  onChange: (draft: TrailDraft) => void;
  canAsk: boolean;
  onAsk: (change: string) => void;
  oldStages: number;
  replace: boolean;
  onReplace: (replace: boolean) => void;
  onBack: () => void;
  onDone: (draft: TrailDraft) => void;
  action: ReturnType<typeof useAction>;
  ready: Path | null;
  onReady: (path: Path) => void;
}) {
  const written = draft.stages.some((stage) => stage.title.trim());
  const [editing, setEditing] = useState<number | null>(written ? null : 0);
  const [change, setChange] = useState("");
  const count = draft.stages.reduce(
    (sum, stage) =>
      sum + stage.steps.filter((step) => step.title.trim()).length,
    0,
  );
  const setStage = (index: number, stage: Partial<TrailStage>) =>
    onChange({
      ...draft,
      stages: draft.stages.map((item, i) =>
        i === index ? { ...item, ...stage } : item,
      ),
    });
  const move = (index: number, by: number) => {
    const stages = [...draft.stages];
    [stages[index], stages[index + by]] = [stages[index + by], stages[index]];
    onChange({ ...draft, stages });
    setEditing(index + by);
  };
  const ready = {
    ...draft,
    dream: draft.dream.trim(),
    stages: draft.stages
      .map((stage) => ({
        ...stage,
        title: stage.title.trim(),
        steps: stage.steps
          .map((step) => ({ ...step, title: step.title.trim() }))
          .filter((step) => step.title),
      }))
      .filter((stage) => stage.title),
  };
  return (
    <section className="journey plan-draft">
      <p className="eyebrow">SEU CAMINHO</p>
      <h1 tabIndex={-1}>
        {written ? "Seu caminho está pronto" : "Monte o seu caminho"}
      </h1>
      <p>
        {written
          ? `${ready.stages.length} ${ready.stages.length === 1 ? "etapa" : "etapas"} e ${count} ${count === 1 ? "passo" : "passos"} até o seu sonho. Toque numa etapa para ver ou mudar.`
          : "Uma etapa é uma parte do sonho. Dentro dela ficam os passos: ações pequenas. Se um passo leva mais de um dia, escolha quantos."}
      </p>
      {!written && offer && (
        <ReadyPath
          path={offer}
          onUse={() => {
            onReady(offer);
            setEditing(null);
          }}
        />
      )}
      <PathBasis id={draft.base} />
      <label className="draft-card draft-dream-field">
        Meu sonho
        <textarea
          rows={2}
          maxLength={500}
          value={draft.dream}
          onChange={(event) =>
            onChange({ ...draft, dream: event.target.value })
          }
        />
      </label>
      <ol className="draft-stages">
        {draft.stages.map((stage, index) => (
          <li key={index} className="draft-card">
            {editing === index ? (
              <fieldset>
                <legend>Etapa {index + 1}</legend>
                <label>
                  O que você quer conseguir nesta etapa?
                  <input
                    maxLength={trailLimits.title}
                    placeholder="Ex.: Ter o dinheiro para começar"
                    value={stage.title}
                    onChange={(event) =>
                      setStage(index, { title: event.target.value })
                    }
                  />
                </label>
                <p className="draft-steps-label">Passos</p>
                {stage.steps.map((step, at) => (
                  <div className="draft-step-row" key={at}>
                    <input
                      aria-label={`Passo ${at + 1}`}
                      maxLength={trailLimits.title}
                      placeholder="Ex.: Anotar meus gastos de hoje"
                      value={step.title}
                      onChange={(event) =>
                        setStage(index, {
                          steps: stage.steps.map((item, i) =>
                            // A step written again from zero loses the old
                            // instructions; a small fix keeps them.
                            i === at
                              ? event.target.value
                                ? { ...item, title: event.target.value }
                                : emptyStep()
                              : item,
                          ),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Tirar o passo ${at + 1}`}
                      onClick={() =>
                        setStage(index, {
                          steps: stage.steps.filter((_, i) => i !== at),
                        })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                    <PaceField
                      label="Dias para completar"
                      ariaLabel={`Dias do passo ${at + 1}`}
                      value={step}
                      onChange={(pace) =>
                        setStage(index, {
                          steps: stage.steps.map((item, i) => {
                            if (i !== at) return item;
                            const { days: _d, weekdays: _w, ...rest } = item;
                            return {
                              ...rest,
                              ...(pace.days ? { days: pace.days } : {}),
                              ...(pace.weekdays
                                ? { weekdays: pace.weekdays }
                                : {}),
                            };
                          }),
                        })
                      }
                    />
                  </div>
                ))}
                {stage.steps.length < 12 && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      setStage(index, { steps: [...stage.steps, emptyStep()] })
                    }
                  >
                    <Plus size={16} /> Passo
                  </button>
                )}
                <div className="draft-stage-tools">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setEditing(null)}
                  >
                    Pronto
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Fazer esta etapa antes"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Fazer esta etapa depois"
                    disabled={index === draft.stages.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={17} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Tirar a etapa ${index + 1}`}
                    onClick={() => {
                      setEditing(null);
                      onChange({
                        ...draft,
                        stages: draft.stages.filter((_, i) => i !== index),
                      });
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </fieldset>
            ) : (
              <details>
                <summary>
                  <span className="draft-number">{index + 1}</span>
                  <span>
                    <strong>{stage.title || "Etapa sem nome"}</strong>
                    <small>
                      {stage.steps.length}{" "}
                      {stage.steps.length === 1 ? "passo" : "passos"}
                    </small>
                  </span>
                </summary>
                <ul>
                  {stage.steps.map((step, at) => (
                    <li key={at}>
                      {step.title}
                      {step.weekdays && (
                        <span className="muted"> · sessão</span>
                      )}
                      {step.days && (
                        <span className="muted"> · {step.days} dias</span>
                      )}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setEditing(index)}
                >
                  <Pencil size={15} /> Mudar esta etapa
                </button>
              </details>
            )}
          </li>
        ))}
      </ol>
      {draft.stages.length < 12 && (
        <button
          type="button"
          className="text-button"
          onClick={() => {
            onChange({ ...draft, stages: [...draft.stages, emptyStage()] });
            setEditing(draft.stages.length);
          }}
        >
          <Plus size={17} /> Adicionar etapa
        </button>
      )}
      {canAsk && (
        <details className="draft-ask">
          <summary>Pedir uma mudança à IA</summary>
          <label>
            O que você quer mudar?
            <textarea
              rows={2}
              maxLength={800}
              placeholder="Ex.: Quero passos menores no começo."
              value={change}
              onChange={(event) => setChange(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!change.trim() || action.pending}
            onClick={() => onAsk(change)}
          >
            Refazer o caminho
          </button>
        </details>
      )}
      {oldStages > 0 && (
        <label className="check-label">
          <input
            type="checkbox"
            checked={replace}
            onChange={(event) => onReplace(event.target.checked)}
          />{" "}
          {oldStages === 1
            ? "Tirar a etapa antiga que ainda não comecei"
            : `Tirar as ${oldStages} etapas antigas que ainda não comecei`}
        </label>
      )}
      <Feedback action={action} />
      <div className="inline-actions draft-end">
        <button type="button" className="secondary" onClick={onBack}>
          Voltar
        </button>
        <button
          type="button"
          disabled={!ready.dream || !ready.stages.length || action.pending}
          onClick={() => onDone(ready)}
        >
          É esse o meu caminho
        </button>
      </div>
    </section>
  );
}

/** The promise is made: the path starts. */
function Sealed({ store, dreamId }: ScreenProps & { dreamId: string }) {
  const [picking, setPicking] = useState(false);
  const planted = store.data.garden.plant;
  const dream = allDreams(store.data).find((item) => item.id === dreamId);
  const first = dream && dreamTrail(store.data, dream).step;
  return (
    <section className="journey sealed">
      <Celebrate sound="seal" />
      <svg viewBox="40 40 120 150" aria-hidden="true">
        <Pot pot={store.data.garden.pot ?? "terracota"} x={100} y={130} />
        <Plant plant={planted ?? "girassol"} stage={1} x={100} y={130} />
      </svg>
      <h1 tabIndex={-1}>Compromisso feito!</h1>
      <p>
        {first
          ? `Seu primeiro passo: ${first.title}`
          : "Seu caminho começa agora."}
      </p>
      <div className="inline-actions">
        {!planted && (
          <button type="button" onClick={() => setPicking(true)}>
            Escolher minha planta
          </button>
        )}
        <a href="#/plano" className={planted ? "button" : "button secondary"}>
          Ver minha trilha
        </a>
      </div>
      {!planted && (
        <p className="small muted">
          Ela fica no seu jardim e cresce a cada passo que você faz.
        </p>
      )}
      <ReminderInvite />
      {picking && (
        <PlantPicker
          title="Plante o seu sonho"
          intro="Escolha a planta que vai crescer junto com o seu sonho."
          potChoices={gardenState(store.data).pots}
          onClose={() => setPicking(false)}
          onDone={(plant, pot) =>
            plantGarden(store, plant, pot).then(() => {
              setPicking(false);
              location.hash = "/plano";
            })
          }
        />
      )}
    </section>
  );
}
