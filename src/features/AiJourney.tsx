import { useState } from "react";
import { AiWorking } from "../components/AiWorking";
import { Feedback, type ScreenProps } from "../components/ui";
import { addPlan, allDreams } from "../data/dreams";
import { aiEnabled, suggest } from "../data/dreamAi";
import { useAction } from "../data/useAction";
import type { PlanDraft } from "../../supabase/functions/_shared/plan";

const questions = [
  [
    "O que você quer que esteja diferente na sua vida?",
    "Ex.: Quero viajar com a minha família.",
  ],
  [
    "Por que isso importa para você?",
    "Ex.: Quero passar mais tempo com a minha família.",
  ],
  [
    "O que você já tem ou já fez que pode ajudar?",
    "Ex.: Já anotei dois lugares que queremos conhecer.",
  ],
  [
    "O que mais atrapalha hoje?",
    "Ex.: Ainda não sei quanto a viagem custaria.",
  ],
  [
    "O que cabe na sua rotina agora?",
    "Ex.: Tenho 30 minutos livres no domingo.",
  ],
];

export function AiJourney({
  store,
  dreamId,
}: ScreenProps & { dreamId?: string }) {
  const draftKey = dreamId ?? "new";
  const saved = store.data.ai_journeys[draftKey] ?? {
    answers: [],
    extra: "",
    focus: "",
    ideas: [],
    question: "",
    choice: "",
  };
  const target = allDreams(store.data).find((dream) => dream.id === dreamId);
  const [answers, setAnswers] = useState<string[]>(() =>
    saved.answers.length
      ? saved.answers
      : target
        ? [target.description.slice(0, 800)]
        : [],
  );
  const [step, setStep] = useState(() =>
    Math.min(saved.answers.length, questions.length - 1),
  );
  const [focus, setFocus] = useState(saved.focus ?? "");
  const [refinement, setRefinement] = useState("");
  const [question, setQuestion] = useState(saved.question);
  const [extra, setExtra] = useState(saved.extra);
  const [ideas, setIdeas] = useState(saved.ideas);
  const [choice, setChoice] = useState(saved.choice);
  const [keepIdeas, setKeepIdeas] = useState(true);
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const action = useAction();

  function persist(
    values = answers,
    nextQuestion = question,
    nextIdeas = ideas,
    nextFocus = focus,
  ) {
    return store.mutate((data) => {
      data.ai_journeys[draftKey] = {
        answers: values,
        extra,
        focus: nextFocus,
        ideas: nextIdeas,
        question: nextQuestion,
        choice,
      };
    });
  }

  function request(values: string[], clarification = "", chosenFocus = focus) {
    void action.run(async () => {
      await persist(values, question, ideas, chosenFocus);
      const answer = await suggest({
        mode: "plan",
        answers: values,
        extra: clarification,
        focus: chosenFocus.trim(),
      });
      if (answer.kind === "question") {
        await persist(values, answer.question, answer.ideas, chosenFocus);
        setQuestion(answer.question);
        setIdeas(answer.ideas);
        setDraft(null);
      } else if (answer.kind === "plan") {
        setDraft(answer.plan);
        setRefinement("");
      } else
        throw new Error("A resposta não trouxe um plano. Tente novamente.");
    });
  }

  if (dreamId && (!target || target.archived))
    return (
      <section className="journey">
        <h1>Sonho indisponível</h1>
        <a href="#/plano">Voltar para Meus sonhos</a>
      </section>
    );

  if (draft)
    return (
      <section className="journey">
        <p className="eyebrow">MEU PLANO</p>
        <h1>Seu rascunho está pronto</h1>
        <p>
          Deixe só o que faz sentido para você. Ao salvar, as metas entram no
          seu plano.
        </p>
        <p className="small muted">
          Se a meta pede várias sessões, escolha os dias em Planejar sessões
          depois de salvar.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const plan = {
              dream: draft.dream.trim(),
              goals: draft.goals
                .filter((goal) => goal.title.trim())
                .map((goal) => ({
                  title: goal.title.trim(),
                  step: goal.step.trim(),
                  milestone: goal.milestone?.trim(),
                  criterion: goal.criterion?.trim(),
                })),
            };
            if (!plan.dream) return;
            void action
              .run(() =>
                store.mutate((data) =>
                  addPlan(
                    data,
                    plan,
                    keepIdeas ? ideas.filter((idea) => idea !== choice) : [],
                    target?.id,
                    answers[4],
                  ),
                ),
              )
              .then((ok) => {
                if (ok) location.hash = "/plano";
              });
          }}
        >
          <label>
            Meu sonho
            <textarea
              required
              maxLength={500}
              value={draft.dream}
              onChange={(event) =>
                setDraft({ ...draft, dream: event.target.value })
              }
            />
          </label>
          {draft.goals.map((goal, index) => (
            <fieldset key={index}>
              <legend>Meta maior {index + 1}</legend>
              <label>
                O que quero conseguir
                <input
                  required
                  maxLength={500}
                  value={goal.title}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      goals: draft.goals.map((item, i) =>
                        i === index
                          ? { ...item, title: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Meta pequena
                <input
                  maxLength={500}
                  value={goal.milestone ?? ""}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      goals: draft.goals.map((item, i) =>
                        i === index
                          ? { ...item, milestone: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              {goal.milestone?.trim() && (
                <label>
                  Como vou saber que consegui?
                  <input
                    maxLength={500}
                    placeholder="Ex.: Fazer a rotina em três dias que eu escolher."
                    value={goal.criterion ?? ""}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        goals: draft.goals.map((item, i) =>
                          i === index
                            ? { ...item, criterion: event.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                </label>
              )}
              <label>
                Primeira tarefa
                <input
                  maxLength={500}
                  value={goal.step}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      goals: draft.goals.map((item, i) =>
                        i === index
                          ? { ...item, step: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              {goal.milestone?.trim() && goal.step.trim() && (
                <p className="small muted">
                  “{goal.step}” ajuda você a alcançar “{goal.milestone}”. Essa
                  meta pequena faz parte de “{goal.title}”.
                </p>
              )}
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    goals: draft.goals.filter((_, i) => i !== index),
                  })
                }
              >
                Excluir esta meta
              </button>
            </fieldset>
          ))}
          {ideas.some((idea) => idea !== choice) && (
            <label className="check-label">
              <input
                type="checkbox"
                checked={keepIdeas}
                onChange={(event) => setKeepIdeas(event.target.checked)}
              />{" "}
              Guardar as outras ideias em Meus sonhos
            </label>
          )}
          <div className="inline-actions">
            <button
              type="button"
              className="secondary"
              onClick={() =>
                setDraft({
                  ...draft,
                  goals: [...draft.goals, { title: "", step: "" }],
                })
              }
            >
              Adicionar meta
            </button>
            <button disabled={action.pending || !draft.dream.trim()}>
              Salvar meu plano
            </button>
          </div>
          {aiEnabled && answers.length === questions.length && (
            <div>
              <label>
                O que você gostaria de mudar na sugestão?
                <textarea
                  rows={2}
                  maxLength={500}
                  value={refinement}
                  disabled={action.pending}
                  placeholder="Ex.: Quero cumprir meus compromissos. Duas horas é o tempo que tenho, não minha meta."
                  onChange={(event) => setRefinement(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="secondary"
                disabled={action.pending || !refinement.trim()}
                onClick={() => {
                  const revised = [focus.trim(), refinement.trim()]
                    .filter(Boolean)
                    .join(" — ")
                    .slice(-800);
                  setFocus(revised);
                  request(
                    answers,
                    extra.trim() ||
                      choice ||
                      "Use a orientação revisada para refazer o rascunho.",
                    revised,
                  );
                }}
              >
                Refazer sugestão
              </button>
            </div>
          )}
          <Feedback action={action} />
          <AiWorking />
        </form>
      </section>
    );

  const value = answers[step] ?? "";
  const final = step === questions.length - 1;
  async function next(valueToSave: string) {
    const values = [...answers];
    values[step] = valueToSave.trim() || "Ainda não sei";
    setAnswers(values);
    if (final) request(values);
    else if (await action.run(() => persist(values))) setStep(step + 1);
  }

  return (
    <section className="journey">
      <p className="eyebrow">MEU SONHO</p>
      <h1>Me ajude a montar meu plano</h1>
      <p>
        Suas respostas são enviadas à IA quando você pede uma sugestão. Fotos e
        páginas do mural ficam neste navegador.
      </p>
      <p className="small">
        Prefere fazer sozinho?{" "}
        <a href={dreamId ? `#/montar-plano/${dreamId}` : "#/montar-plano/novo"}>
          Montar com a escada, passo a passo
        </a>
      </p>
      <p>
        {question
          ? "Uma última pergunta"
          : `Pergunta ${step + 1} de ${questions.length}`}
      </p>
      <progress max={questions.length} value={step + 1} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (question)
            request(
              answers,
              choice
                ? [choice, extra.trim()]
                    .filter(Boolean)
                    .join(" — ")
                    .slice(0, 800)
                : extra.trim() || "Ainda não sei",
            );
          else void next(value);
        }}
      >
        <label>
          {question || questions[step][0]}
          <textarea
            key={question || step}
            disabled={action.pending}
            rows={4}
            maxLength={800}
            value={question ? extra : value}
            onChange={(event) =>
              question
                ? setExtra(event.target.value)
                : setAnswers((previous) => {
                    const values = [...previous];
                    values[step] = event.target.value;
                    return values;
                  })
            }
          />
        </label>
        {!question && <p className="small muted">{questions[step][1]}</p>}
        {!question && final && (
          <label>
            O que você quer conseguir primeiro no dia a dia?{" "}
            <span className="muted">(opcional)</span>
            <textarea
              rows={2}
              maxLength={800}
              value={focus}
              disabled={action.pending}
              placeholder="Ex.: Começar as tarefas importantes que costumo adiar."
              onChange={(event) => setFocus(event.target.value)}
            />
          </label>
        )}
        {question && ideas.length > 0 && (
          <fieldset disabled={action.pending}>
            <legend>Qual ideia você quer planejar primeiro?</legend>
            {ideas.map((idea, index) => (
              <label key={index} className="check-label">
                <input
                  type="radio"
                  name="dream-idea"
                  checked={choice === idea}
                  onChange={() => setChoice(idea)}
                />{" "}
                {idea}
              </label>
            ))}
          </fieldset>
        )}
        <div className="inline-actions">
          {!question && step > 0 && (
            <button
              type="button"
              className="secondary"
              disabled={action.pending}
              onClick={() => setStep(step - 1)}
            >
              Voltar
            </button>
          )}
          {!question && !final && (
            <button
              type="button"
              className="text-button"
              disabled={action.pending}
              onClick={() => void next("Ainda não sei")}
            >
              Ainda não sei
            </button>
          )}
          <button
            disabled={
              action.pending ||
              ((final || !!question) && !aiEnabled) ||
              (!!question && ideas.length > 0 && !choice)
            }
          >
            {action.pending
              ? "Aguarde…"
              : final || question
                ? "Montar meu plano"
                : "Continuar"}
          </button>
        </div>
        <Feedback action={action} />
        <AiWorking />
      </form>
      <div className="inline-actions">
        <button
          type="button"
          className="text-button"
          disabled={action.pending}
          onClick={() => {
            void action
              .run(() => persist())
              .then((ok) => {
                if (ok)
                  setDraft({
                    dream:
                      target?.description ||
                      (answers[0] === "Ainda não sei" ? "" : answers[0] || ""),
                    goals: [],
                  });
              });
          }}
        >
          Montar à mão
        </button>
        <button
          type="button"
          className="text-button"
          disabled={action.pending}
          onClick={() => {
            void action
              .run(() => persist())
              .then((ok) => {
                if (ok) location.hash = "/plano";
              });
          }}
        >
          Salvar respostas e sair
        </button>
      </div>
    </section>
  );
}
