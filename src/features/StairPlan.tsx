import { ArrowLeft, ArrowRight, Check, Plus, Sparkles, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Feedback, type ScreenProps } from "../components/ui";
import { aiEnabled } from "../data/dreamAi";
import { allDreams, focusDream } from "../data/dreams";
import {
  addStairGoal,
  addStairStep,
  bigGoals,
  canRemoveGoal,
  chosenBigGoal,
  cleanSentence,
  emptyBigGoal,
  LAST_STAGE,
  pendingSteps,
  removeStairGoal,
  removeStairStep,
  resumeStage,
  saveDream,
  saveObstacle,
  saveWhy,
  scheduleStep,
  smallGoals,
  STAIR_LIMIT,
  stages,
  startDays,
  stepGoal,
} from "../data/stairPlan";
import { useAction } from "../data/useAction";
import { REVEAL_KEY } from "../data/muralPreview";

const levels = ["Passos", "Metas pequenas", "Metas maiores", "Sonho"];
const feelingChoices = [
  "Feliz",
  "Em paz",
  "Com orgulho",
  "Com coragem",
  "Livre",
  "Com energia",
];
const obstacleChoices = [
  "Falta de tempo",
  "Esquecer",
  "Preguiça",
  "Medo de errar",
  "Cansaço",
];
const stepVerbs = [
  "Separar",
  "Procurar",
  "Perguntar",
  "Treinar",
  "Escrever",
  "Guardar",
];
// The same three dreams in every stage, so the person sees each one grow.
const examples = {
  dream: ["aprender a desenhar", "ter uma bicicleta", "conhecer a praia"],
  big: [
    "Terminar 10 desenhos",
    "Juntar R$ 300",
    "Planejar a viagem com a família",
  ],
  small: [
    "Desenhar 3 árvores este mês",
    "Guardar R$ 50 este mês",
    "Descobrir quanto custa a passagem",
  ],
  step: [
    "Separar lápis e papel",
    "Escolher um pote para guardar o dinheiro",
    "Escrever a lista do que levar",
  ],
  plan: [
    "Se eu esquecer, então eu deixo um bilhete no espelho.",
    "Se eu ficar sem tempo, então eu faço só 5 minutos.",
  ],
};

/**
 * Builds the dream, goals and steps one stage at a time, without AI. Each
 * answer is saved as the regular plan as soon as the person gives it.
 */
export function StairPlan({
  store,
  dreamId: routeDream,
}: ScreenProps & { dreamId?: string }) {
  const { data } = store;
  const [dreamId, setDreamId] = useState<string | undefined>(() => {
    if (routeDream === "novo") return undefined;
    if (routeDream) return routeDream;
    const focused = focusDream(data);
    return focused.description || focused.id === data.dream.id
      ? focused.id
      : undefined;
  });
  const dream = allDreams(data).find((item) => item.id === dreamId);
  const [stage, setStage] = useState(0);
  const [bigId, setBigId] = useState<string>();
  const [smallId, setSmallId] = useState<string>();
  const action = useAction();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (stage) heading.current?.focus();
  }, [stage]);

  const big = dream ? chosenBigGoal(data, dream, bigId) : undefined;
  const target = big ? stepGoal(data, big, smallId) : undefined;
  const resume = resumeStage(data, dream);
  const go = (next: number) =>
    setStage(Math.max(0, Math.min(LAST_STAGE, next)));
  const save = (recipe: Parameters<typeof store.mutate>[0], next?: number) =>
    void action
      .run(() => store.mutate(recipe))
      .then((ok) => {
        if (ok && next !== undefined) go(next);
      });

  if (routeDream && routeDream !== "novo" && !dream)
    return (
      <section className="journey">
        <h1>Sonho indisponível</h1>
        <a className="button" href="#/plano">
          Ver meu plano
        </a>
      </section>
    );

  const level = stages[stage].level;
  return (
    <section className="journey stair-plan">
      <a
        className="text-button stair-exit"
        href={dream?.description ? `#/plano/sonho/${dream.id}` : "#/plano"}
      >
        <ArrowLeft size={16} /> Salvar e sair
      </a>
      <p className="eyebrow">MONTAR MEU PLANO</p>
      {stage > 0 && (
        <>
          <div className="progress-label">
            <span>
              Etapa {stage} de {LAST_STAGE} · {stages[stage].title}
            </span>
            <span>{Math.round((stage / LAST_STAGE) * 100)}%</span>
          </div>
          <progress value={stage} max={LAST_STAGE} />
        </>
      )}
      <Stair level={level} done={stage === LAST_STAGE} />

      {stage === 0 && (
        <>
          <h1>Vamos montar seu plano como uma escada</h1>
          <ul className="stair-intro">
            <li>
              <strong>No topo</strong> fica o seu sonho.
            </li>
            <li>
              <strong>No meio</strong> ficam as metas: primeiro as maiores,
              depois as pequenas.
            </li>
            <li>
              <strong>Embaixo</strong> ficam os passos: coisas bem pequenas, que
              você faz em poucos minutos.
            </li>
          </ul>
          <p>
            Você responde uma pergunta de cada vez. Tudo fica salvo, e dá para
            mudar depois.
          </p>
          <div className="actions">
            {resume > 1 && dream?.description ? (
              <>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => go(1)}
                >
                  Começar do início
                </button>
                <button type="button" onClick={() => go(resume)}>
                  Continuar de onde parei <ArrowRight size={17} />
                </button>
              </>
            ) : (
              <button type="button" onClick={() => go(1)}>
                Começar <ArrowRight size={17} />
              </button>
            )}
          </div>
          {aiEnabled && (
            <p className="small muted">
              Prefere ajuda?{" "}
              <a
                href={
                  dream?.description
                    ? `#/novo-sonho/${dream.id}`
                    : "#/novo-sonho"
                }
              >
                Montar com a IA
              </a>
            </p>
          )}
        </>
      )}

      {stage === 1 && (
        <DreamStage
          key={dream?.id ?? "new"}
          heading={heading}
          initial={dream?.description ?? ""}
          pending={action.pending}
          onBack={() => go(0)}
          onSave={(description) => {
            let saved = "";
            void action
              .run(() =>
                store.mutate((draft) => {
                  saved = saveDream(draft, dreamId, description);
                }),
              )
              .then((ok) => {
                if (!ok) return;
                setDreamId(saved);
                go(2);
              });
          }}
        />
      )}

      {stage === 2 && dream && (
        <WhyStage
          heading={heading}
          initialFeelings={dream.feelings}
          initialWhy={dream.why}
          pending={action.pending}
          onBack={() => go(1)}
          onSave={(feelings, why) =>
            save((draft) => saveWhy(draft, dream.id, feelings, why), 3)
          }
        />
      )}

      {stage === 3 && dream && (
        <>
          <h1 tabIndex={-1} ref={heading}>
            O que precisa acontecer antes?
          </h1>
          <p>
            Imagine que o seu sonho já aconteceu. O que você conseguiu no
            caminho? Essas são as <strong>metas maiores</strong>.
          </p>
          <Examples items={examples.big} />
          <ItemList
            items={bigGoals(data, dream).map((goal) => ({
              id: goal.id,
              title: goal.title,
              removable: canRemoveGoal(data, goal.id),
            }))}
            onRemove={(id) => save((draft) => removeStairGoal(draft, id))}
            pending={action.pending}
          />
          <AddItem
            label="Uma meta maior"
            limitText="Já são 3 metas maiores. Para colocar mais, use Meus sonhos."
            full={bigGoals(data, dream).length >= STAIR_LIMIT}
            check="Dá para saber quando ficou pronta?"
            hint="Coloque um número ou algo que dá para ver. Em vez de “desenhar melhor”, escreva “terminar 10 desenhos”."
            pending={action.pending}
            onAdd={(title) =>
              save((draft) => void addStairGoal(draft, dream.id, title))
            }
          />
          <Actions
            pending={action.pending}
            onBack={() => go(2)}
            onNext={() => go(4)}
            canNext={bigGoals(data, dream).length > 0}
            nextHint="Escreva pelo menos uma meta maior."
          />
        </>
      )}

      {stage === 4 && dream && big && (
        <>
          <h1 tabIndex={-1} ref={heading}>
            Agora, pedaços menores
          </h1>
          <p>
            Divida a meta maior em <strong>metas pequenas</strong>: coisas que
            dá para terminar em algumas semanas.
          </p>
          <Choose
            legend="Por qual meta maior você quer começar?"
            options={bigGoals(data, dream)}
            value={big.id}
            onChange={(id) => {
              setBigId(id);
              setSmallId(undefined);
            }}
          />
          <Examples items={examples.small} />
          <ItemList
            items={smallGoals(data, big.id).map((goal) => ({
              id: goal.id,
              title: goal.title,
              removable: canRemoveGoal(data, goal.id),
            }))}
            onRemove={(id) => save((draft) => removeStairGoal(draft, id))}
            pending={action.pending}
          />
          <AddItem
            label={`Uma meta pequena de “${big.title}”`}
            limitText="Já são 3 metas pequenas. Comece por elas!"
            full={smallGoals(data, big.id).length >= STAIR_LIMIT}
            check="Você consegue se imaginar terminando em algumas semanas?"
            hint="Divida de novo: o que vem primeiro? Em vez de “juntar R$ 300”, escreva “guardar R$ 50 este mês”."
            pending={action.pending}
            onAdd={(title) =>
              save((draft) => void addStairGoal(draft, dream.id, title, big.id))
            }
          />
          <Actions
            pending={action.pending}
            onBack={() => go(3)}
            onNext={() => go(5)}
            canNext={smallGoals(data, big.id).length > 0}
            nextHint="Escreva uma meta pequena, ou pule se essa meta já é pequena."
            extra={
              !smallGoals(data, big.id).length && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => go(5)}
                >
                  Pular: essa meta já é pequena
                </button>
              )
            }
          />
        </>
      )}

      {stage === 5 && dream && big && target && (
        <>
          <h1 tabIndex={-1} ref={heading}>
            Qual é o primeiro passo?
          </h1>
          <p>
            <strong>Passo</strong> é uma coisa bem pequena, que você faz em
            poucos minutos. Comece com uma ação.
          </p>
          {smallGoals(data, big.id).length > 1 && (
            <Choose
              legend="Para qual meta pequena?"
              options={smallGoals(data, big.id)}
              value={target.id}
              onChange={setSmallId}
            />
          )}
          <p className="stair-for">
            Para: <strong>{target.title}</strong>
          </p>
          <Examples items={examples.step} />
          <ItemList
            items={pendingSteps(data, target.id).map((task) => ({
              id: task.id,
              title: task.title,
              removable: true,
            }))}
            onRemove={(id) => save((draft) => removeStairStep(draft, id))}
            pending={action.pending}
          />
          <AddItem
            label="Um passo"
            limitText="Já são 3 passos. Quando fizer um, você coloca o próximo."
            full={pendingSteps(data, target.id).length >= STAIR_LIMIT}
            check="Dá para fazer em até 10 minutos, sem precisar pedir para ninguém?"
            hint="Deixe menor. Em vez de “aprender a nadar”, escreva “procurar onde tem aula de natação perto de casa”."
            starters={stepVerbs}
            pending={action.pending}
            onAdd={(title) =>
              save((draft) => addStairStep(draft, target.id, title))
            }
          />
          <Actions
            pending={action.pending}
            onBack={() => go(4)}
            onNext={() => go(6)}
            canNext={pendingSteps(data, target.id).length > 0}
            nextHint="Escreva pelo menos um passo."
          />
        </>
      )}

      {stage === 6 && big && (
        <ObstacleStage
          key={big.id}
          heading={heading}
          initialObstacle={big.obstacle}
          initialAlternative={big.alternative}
          pending={action.pending}
          onBack={() => go(5)}
          onSave={(obstacle, alternative) =>
            save(
              (draft) => saveObstacle(draft, big.id, obstacle, alternative),
              7,
            )
          }
          onSkip={() => go(7)}
        />
      )}

      {stage === 7 && target && (
        <WhenStage
          key={target.id}
          heading={heading}
          step={pendingSteps(data, target.id)[0]}
          pending={action.pending}
          onBack={() => go(6)}
          onSave={(taskId, date) =>
            save((draft) => {
              if (taskId) scheduleStep(draft, taskId, date);
              draft.profile.journey_completed = true;
            }, LAST_STAGE)
          }
        />
      )}

      {stage === LAST_STAGE && dream && (
        <>
          <h1 tabIndex={-1} ref={heading}>
            Sua escada está pronta! ✦
          </h1>
          <p>Você sobe um degrau de cada vez. Comece pelo primeiro passo.</p>
          <div className="stair-summary">
            <p className="stair-summary-dream">
              <Sparkles size={18} aria-hidden="true" /> {dream.description}
            </p>
            <ul>
              {bigGoals(data, dream).map((goal) => (
                <li key={goal.id}>
                  <strong>{goal.title}</strong>
                  {smallGoals(data, goal.id).length > 0 && (
                    <ul>
                      {smallGoals(data, goal.id).map((small) => (
                        <li key={small.id}>
                          {small.title}
                          <StepList steps={pendingSteps(data, small.id)} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <StepList steps={pendingSteps(data, goal.id)} />
                </li>
              ))}
            </ul>
          </div>
          <div className="actions stair-done">
            <a
              className="button"
              href="#/"
              onClick={() => sessionStorage.setItem(REVEAL_KEY, "1")}
            >
              Ver meu dia <ArrowRight size={17} />
            </a>
            <a className="button secondary" href="#/mural">
              Montar meu mural
            </a>
            <a className="text-button" href={`#/plano/sonho/${dream.id}`}>
              Ver meu plano
            </a>
            {emptyBigGoal(data, dream, big?.id) && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setBigId(emptyBigGoal(data, dream, big?.id)?.id);
                  setSmallId(undefined);
                  go(4);
                }}
              >
                Dividir outra meta maior
              </button>
            )}
          </div>
          <p className="small muted">
            Você pode mudar tudo depois em Meus sonhos.
          </p>
        </>
      )}
      <Feedback action={action} />
    </section>
  );
}

/** The staircase, with the part the person is working on highlighted. */
function Stair({ level, done }: { level: number | null; done: boolean }) {
  return (
    <div
      className="stair"
      role="img"
      aria-label={
        done
          ? "Escada completa: passos, metas pequenas, metas maiores e o sonho no topo."
          : level === null
            ? "Escada: passos embaixo, metas no meio e o sonho no topo."
            : `Escada: você está em ${levels[level]}.`
      }
    >
      {levels.map((label, index) => (
        <div
          key={label}
          className="stair-step"
          data-here={index === level}
          data-done={done}
          style={{ height: `${44 + index * 26}px` }}
        >
          {index === 3 && (
            <Sparkles className="stair-star" size={18} aria-hidden="true" />
          )}
          <span>{label}</span>
          {index === level && <small>Você está aqui</small>}
        </div>
      ))}
    </div>
  );
}

function Examples({ items }: { items: string[] }) {
  return (
    <div className="stair-examples">
      <span>Exemplos:</span>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** A yes or no test, with a tip when the answer is not yes. */
function YesNo({
  question,
  hint,
  answer,
  onAnswer,
}: {
  question: string;
  hint: string;
  answer: "yes" | "no" | null;
  onAnswer: (answer: "yes" | "no") => void;
}) {
  return (
    <div className="stair-check" role="group" aria-label={question}>
      <p>
        <strong>Teste:</strong> {question}
      </p>
      <div className="stair-check-buttons">
        <button
          type="button"
          className={answer === "yes" ? "" : "secondary"}
          aria-pressed={answer === "yes"}
          onClick={() => onAnswer("yes")}
        >
          Sim
        </button>
        <button
          type="button"
          className="secondary"
          aria-pressed={answer === "no"}
          onClick={() => onAnswer("no")}
        >
          Ainda não
        </button>
      </div>
      {answer === "no" && <p className="stair-tip">Dica: {hint}</p>}
    </div>
  );
}

function ItemList({
  items,
  onRemove,
  pending,
}: {
  items: { id: string; title: string; removable: boolean }[];
  onRemove: (id: string) => void;
  pending: boolean;
}) {
  if (!items.length) return null;
  return (
    <ul className="stair-items">
      {items.map((item) => (
        <li key={item.id}>
          <Check size={16} aria-hidden="true" />
          <span>{item.title}</span>
          {item.removable && (
            <button
              type="button"
              className="icon-button"
              aria-label={`Tirar “${item.title}”`}
              disabled={pending}
              onClick={() => onRemove(item.id)}
            >
              <X size={16} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Writes one item, asks the test, then adds it. */
function AddItem({
  label,
  limitText,
  full,
  check,
  hint,
  starters,
  pending,
  onAdd,
}: {
  label: string;
  limitText: string;
  full: boolean;
  check: string;
  hint: string;
  starters?: string[];
  pending: boolean;
  onAdd: (title: string) => void;
}) {
  const [value, setValue] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (full) return <p className="small muted">{limitText}</p>;
  const title = cleanSentence(value);
  function add() {
    onAdd(title.slice(0, 500));
    setValue("");
    setAsking(false);
    setAnswer(null);
    input.current?.focus();
  }
  return (
    <div className="stair-add">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (title) setAsking(true);
        }}
      >
        <label>
          {label}
          <input
            ref={input}
            value={value}
            maxLength={500}
            onChange={(event) => {
              setValue(event.target.value);
              setAsking(false);
              setAnswer(null);
            }}
          />
        </label>
        {starters && (
          <div className="stair-chips" aria-label="Comece com uma ação">
            {starters.map((verb) => (
              <button
                key={verb}
                type="button"
                className="chip"
                onClick={() => {
                  setValue(`${verb} `);
                  setAsking(false);
                  setAnswer(null);
                  input.current?.focus();
                }}
              >
                {verb}…
              </button>
            ))}
          </div>
        )}
        {!asking && (
          <button
            type="submit"
            className="secondary"
            disabled={!title || pending}
          >
            <Plus size={16} /> Adicionar
          </button>
        )}
      </form>
      {asking && (
        <>
          <YesNo
            question={check}
            hint={hint}
            answer={answer}
            onAnswer={(next) => {
              setAnswer(next);
              if (next === "yes") add();
            }}
          />
          {answer === "no" && (
            <div className="inline-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setAsking(false);
                  setAnswer(null);
                  input.current?.focus();
                }}
              >
                Mudar o texto
              </button>
              <button
                type="button"
                className="text-button"
                disabled={pending}
                onClick={add}
              >
                Adicionar assim mesmo
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Choose({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { id: string; title: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (options.length < 2) return null;
  return (
    <fieldset className="options stair-choose">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label
          key={option.id}
          className={`option ${value === option.id ? "selected" : ""}`}
        >
          <input
            type="radio"
            checked={value === option.id}
            onChange={() => onChange(option.id)}
          />
          {option.title}
        </label>
      ))}
    </fieldset>
  );
}

function Actions({
  pending,
  onBack,
  onNext,
  canNext,
  nextHint,
  extra,
}: {
  pending: boolean;
  onBack: () => void;
  onNext: () => void;
  canNext: boolean;
  nextHint: string;
  extra?: ReactNode;
}) {
  return (
    <>
      {!canNext && <p className="small muted">{nextHint}</p>}
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={pending}
          onClick={onBack}
        >
          Voltar
        </button>
        <div className="stair-next">
          {extra}
          <button type="button" disabled={!canNext || pending} onClick={onNext}>
            Continuar <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </>
  );
}

function DreamStage({
  heading,
  initial,
  pending,
  onBack,
  onSave,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
  initial: string;
  pending: boolean;
  onBack: () => void;
  onSave: (description: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [answer, setAnswer] = useState<"yes" | "no" | null>(
    initial ? "yes" : null,
  );
  const description = cleanSentence(value, [
    "um dia eu quero",
    "eu quero",
    "quero",
  ]);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (description && answer) onSave(description.slice(0, 500));
      }}
    >
      <h1 tabIndex={-1} ref={heading}>
        <label htmlFor="stair-dream">Qual é o seu sonho?</label>
      </h1>
      <p>Complete a frase com o que você quer muito.</p>
      <div className="stair-sentence">
        <span aria-hidden="true">Um dia eu quero…</span>
        <textarea
          id="stair-dream"
          aria-label="Um dia eu quero…"
          rows={2}
          maxLength={500}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
      <Examples items={examples.dream} />
      {description && (
        <YesNo
          question="Esse sonho é seu, e não de outra pessoa?"
          hint="Pense: se ninguém fosse ver, você ainda ia querer isso? Se sim, ele é seu. Se não, escreva o que você quer de verdade."
          answer={answer}
          onAnswer={setAnswer}
        />
      )}
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={pending}
          onClick={onBack}
        >
          Voltar
        </button>
        <button type="submit" disabled={!description || !answer || pending}>
          {answer === "no" ? "Continuar assim mesmo" : "Continuar"}{" "}
          <ArrowRight size={17} />
        </button>
      </div>
    </form>
  );
}

function WhyStage({
  heading,
  initialFeelings,
  initialWhy,
  pending,
  onBack,
  onSave,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
  initialFeelings: string[];
  initialWhy: string;
  pending: boolean;
  onBack: () => void;
  onSave: (feelings: string[], why: string) => void;
}) {
  const [feelings, setFeelings] = useState(initialFeelings);
  const [why, setWhy] = useState(initialWhy);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(feelings, why);
      }}
    >
      <h1 tabIndex={-1} ref={heading}>
        Como você vai se sentir quando conseguir?
      </h1>
      <p>Toque em quantos quiser.</p>
      <div className="stair-chips">
        {feelingChoices.map((feeling) => {
          const on = feelings.includes(feeling);
          return (
            <button
              key={feeling}
              type="button"
              className="chip"
              aria-pressed={on}
              onClick={() =>
                setFeelings(
                  on
                    ? feelings.filter((item) => item !== feeling)
                    : [...feelings, feeling],
                )
              }
            >
              {feeling}
            </button>
          );
        })}
      </div>
      <label>
        Por que isso é importante para você? (se quiser)
        <textarea
          rows={3}
          maxLength={800}
          value={why}
          placeholder="Exemplo: porque desenhar me deixa calmo e eu posso inventar coisas."
          onChange={(event) => setWhy(event.target.value)}
        />
      </label>
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={pending}
          onClick={onBack}
        >
          Voltar
        </button>
        <button
          type="submit"
          disabled={(!feelings.length && !why.trim()) || pending}
        >
          Continuar <ArrowRight size={17} />
        </button>
      </div>
    </form>
  );
}

function ObstacleStage({
  heading,
  initialObstacle,
  initialAlternative,
  pending,
  onBack,
  onSave,
  onSkip,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
  initialObstacle: string;
  initialAlternative: string;
  pending: boolean;
  onBack: () => void;
  onSave: (obstacle: string, alternative: string) => void;
  onSkip: () => void;
}) {
  const [obstacle, setObstacle] = useState(initialObstacle);
  const [alternative, setAlternative] = useState(initialAlternative);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(obstacle, alternative);
      }}
    >
      <h1 tabIndex={-1} ref={heading}>
        E se algo atrapalhar?
      </h1>
      <p>Pensar nisso antes ajuda a não desistir.</p>
      <label htmlFor="stair-obstacle">O que pode atrapalhar?</label>
      <div className="stair-chips">
        {obstacleChoices.map((choice) => (
          <button
            key={choice}
            type="button"
            className="chip"
            aria-pressed={obstacle === choice}
            onClick={() => setObstacle(choice)}
          >
            {choice}
          </button>
        ))}
      </div>
      <input
        id="stair-obstacle"
        maxLength={500}
        value={obstacle}
        onChange={(event) => setObstacle(event.target.value)}
      />
      <div className="stair-sentence">
        <span aria-hidden="true">
          Se {obstacle.trim() ? `“${obstacle.trim()}”` : "isso"} acontecer,
          então eu…
        </span>
        <textarea
          aria-label="Se isso acontecer, então eu…"
          rows={2}
          maxLength={500}
          value={alternative}
          onChange={(event) => setAlternative(event.target.value)}
        />
      </div>
      <Examples items={examples.plan} />
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={pending}
          onClick={onBack}
        >
          Voltar
        </button>
        <div className="stair-next">
          <button type="button" className="text-button" onClick={onSkip}>
            Pular
          </button>
          <button
            type="submit"
            disabled={!obstacle.trim() || !alternative.trim() || pending}
          >
            Continuar <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </form>
  );
}

function WhenStage({
  heading,
  step,
  pending,
  onBack,
  onSave,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
  step: { id: string; title: string; scheduled_on: string | null } | undefined;
  pending: boolean;
  onBack: () => void;
  onSave: (taskId: string | null, date: string | null) => void;
}) {
  const days = startDays();
  const [date, setDate] = useState<string | null | undefined>(
    step?.scheduled_on ?? undefined,
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(step?.id ?? null, date ?? null);
      }}
    >
      <h1 tabIndex={-1} ref={heading}>
        Quando você vai dar o primeiro passo?
      </h1>
      {step && (
        <p className="stair-for">
          Primeiro passo: <strong>{step.title}</strong>
        </p>
      )}
      <fieldset className="stair-chips stair-days">
        <legend className="sr-only">Escolha o dia</legend>
        {days.map((day) => (
          <label
            key={day.date}
            className={`chip ${date === day.date ? "is-on" : ""}`}
          >
            <input
              type="radio"
              name="day"
              checked={date === day.date}
              onChange={() => setDate(day.date)}
            />
            {day.label}
          </label>
        ))}
        <label className={`chip ${date === null ? "is-on" : ""}`}>
          <input
            type="radio"
            name="day"
            checked={date === null}
            onChange={() => setDate(null)}
          />
          Ainda não sei
        </label>
      </fieldset>
      {date && <p className="small">Ele vai aparecer em Hoje nesse dia.</p>}
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={pending}
          onClick={onBack}
        >
          Voltar
        </button>
        <button type="submit" disabled={date === undefined || pending}>
          Continuar <ArrowRight size={17} />
        </button>
      </div>
    </form>
  );
}

function StepList({ steps }: { steps: { id: string; title: string }[] }) {
  if (!steps.length) return null;
  return (
    <ul className="stair-summary-steps">
      {steps.map((step) => (
        <li key={step.id}>{step.title}</li>
      ))}
    </ul>
  );
}
