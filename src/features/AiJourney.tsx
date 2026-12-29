import { useState, type ReactNode } from "react";
import { AiWorking } from "../components/AiWorking";
import { Feedback, type ScreenProps } from "../components/ui";
import { addPlan, allDreams } from "../data/dreams";
import { aiEnabled, suggest } from "../data/dreamAi";
import { useAction } from "../data/useAction";
import type { PlanDraft } from "../../supabase/functions/_shared/plan";

// One short question at a time, with an example right under it.
const questions = [
  ["Qual é o seu sonho?", "Ex.: Viajar com a minha família."],
  [
    "Por que ele é importante para você?",
    "Ex.: Quero passar mais tempo com quem eu amo.",
  ],
  [
    "O que você já tem que pode ajudar?",
    "Ex.: Já sei dois lugares que quero conhecer.",
  ],
  ["O que está atrapalhando?", "Ex.: Não sei quanto a viagem custa."],
  ["Quanto tempo você tem para isso?", "Ex.: 30 minutos no domingo."],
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
      <DraftView
        draft={draft}
        setDraft={setDraft}
        pending={action.pending}
        otherIdeas={ideas.some((idea) => idea !== choice)}
        keepIdeas={keepIdeas}
        setKeepIdeas={setKeepIdeas}
        canRedo={aiEnabled && answers.length === questions.length}
        refinement={refinement}
        setRefinement={setRefinement}
        onRedo={() => {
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
        onSave={(plan) => {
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
        feedback={
          <>
            <Feedback action={action} />
            <AiWorking />
          </>
        }
      />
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

  function leave() {
    void action
      .run(() => persist())
      .then((ok) => {
        if (ok) location.hash = "/plano";
      });
  }

  return (
    <section className="journey journey-ask">
      <div className="journey-top">
        <p className="eyebrow">
          {question
            ? "UMA ÚLTIMA PERGUNTA"
            : `PERGUNTA ${step + 1} DE ${questions.length}`}
        </p>
        <button
          type="button"
          className="text-button"
          disabled={action.pending}
          onClick={leave}
        >
          Sair
        </button>
      </div>
      <progress
        max={questions.length}
        value={question ? questions.length : step + 1}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (question)
            request(
              answers,
              [choice, extra.trim()]
                .filter(Boolean)
                .join(" — ")
                .slice(0, 800) || "Ainda não sei",
            );
          else void next(value);
        }}
      >
        <label className="journey-question">
          <span>{question || questions[step][0]}</span>
          {!question && (
            <small className="journey-example">{questions[step][1]}</small>
          )}
          {!question && (
            <textarea
              key={step}
              disabled={action.pending}
              rows={3}
              maxLength={800}
              value={value}
              onChange={(event) =>
                setAnswers((previous) => {
                  const values = [...previous];
                  values[step] = event.target.value;
                  return values;
                })
              }
            />
          )}
        </label>
        {question && ideas.length > 0 && (
          <fieldset className="journey-ideas" disabled={action.pending}>
            <legend>Se quiser, toque numa ideia:</legend>
            {ideas.map((idea, index) => (
              <label key={index} className="check-label">
                <input
                  type="radio"
                  name="dream-idea"
                  checked={choice === idea}
                  onClick={() => {
                    // Tapping the chosen idea again lets it go.
                    if (choice === idea) setChoice("");
                  }}
                  onChange={() => setChoice(idea)}
                />{" "}
                {idea}
              </label>
            ))}
          </fieldset>
        )}
        {question && (
          <label>
            {ideas.length > 0 ? "Ou escreva do seu jeito" : "Sua resposta"}
            <textarea
              key="extra"
              disabled={action.pending}
              rows={3}
              maxLength={800}
              value={extra}
              onChange={(event) => setExtra(event.target.value)}
            />
          </label>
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
            disabled={action.pending || ((final || !!question) && !aiEnabled)}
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
      <p className="journey-alt">
        <a href={dreamId ? `#/montar-plano/${dreamId}` : "#/montar-plano/novo"}>
          Prefiro montar sem a IA
        </a>
      </p>
      <p className="journey-note">
        Suas respostas vão para a IA só quando você pede o plano.
      </p>
    </section>
  );
}

/**
 * The plan to confirm: a short summary in everyday words, with the first
 * step in front. Each goal opens for editing only when asked.
 */
function DraftView({
  draft,
  setDraft,
  pending,
  otherIdeas,
  keepIdeas,
  setKeepIdeas,
  canRedo,
  refinement,
  setRefinement,
  onRedo,
  onSave,
  feedback,
}: {
  draft: PlanDraft;
  setDraft: (draft: PlanDraft) => void;
  pending: boolean;
  otherIdeas: boolean;
  keepIdeas: boolean;
  setKeepIdeas: (keep: boolean) => void;
  canRedo: boolean;
  refinement: string;
  setRefinement: (text: string) => void;
  onRedo: () => void;
  onSave: (plan: PlanDraft) => void;
  feedback: ReactNode;
}) {
  // Goals open for editing: the ones just added, or tapped on "Mudar".
  const [open, setOpen] = useState<number[]>(() =>
    draft.goals.length ? [] : [0],
  );
  const [editDream, setEditDream] = useState(!draft.dream.trim());
  const [redo, setRedo] = useState(false);
  const first = draft.goals.find((goal) => goal.step.trim());
  const goal = (index: number, change: Partial<PlanDraft["goals"][number]>) =>
    setDraft({
      ...draft,
      goals: draft.goals.map((item, i) =>
        i === index ? { ...item, ...change } : item,
      ),
    });
  return (
    <section className="journey plan-draft">
      <p className="eyebrow">SEU PLANO</p>
      <h1>Confira e salve</h1>
      <p>Você pode mudar tudo depois.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const plan = {
            dream: draft.dream.trim(),
            goals: draft.goals
              .filter((item) => item.title.trim())
              .map((item) => ({
                title: item.title.trim(),
                step: item.step.trim(),
                milestone: item.milestone?.trim(),
                criterion: item.criterion?.trim(),
              })),
          };
          if (plan.dream) onSave(plan);
        }}
      >
        <div className="draft-card">
          <p className="draft-label">Meu sonho</p>
          {editDream ? (
            <textarea
              aria-label="Meu sonho"
              required
              rows={2}
              maxLength={500}
              value={draft.dream}
              onChange={(event) =>
                setDraft({ ...draft, dream: event.target.value })
              }
            />
          ) : (
            <p className="draft-dream">
              {draft.dream}{" "}
              <button
                type="button"
                className="text-button"
                onClick={() => setEditDream(true)}
              >
                Mudar
              </button>
            </p>
          )}
        </div>
        {first && (
          <div className="draft-card draft-first">
            <p className="draft-label">Meu primeiro passo</p>
            <p className="draft-step">{first.step}</p>
          </div>
        )}
        {draft.goals.length > 0 && (
          <h2 className="draft-title">Minhas metas</h2>
        )}
        {draft.goals.map((item, index) =>
          open.includes(index) ? (
            <fieldset key={index} className="draft-card">
              <label>
                O que você quer conseguir
                <input
                  required
                  maxLength={500}
                  value={item.title}
                  placeholder="Ex.: Juntar R$ 5.000"
                  onChange={(event) =>
                    goal(index, { title: event.target.value })
                  }
                />
              </label>
              <label>
                Primeiro passo
                <input
                  maxLength={500}
                  value={item.step}
                  placeholder="Ex.: Abrir uma poupança"
                  onChange={(event) =>
                    goal(index, { step: event.target.value })
                  }
                />
              </label>
              <div className="inline-actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={!item.title.trim()}
                  onClick={() => setOpen(open.filter((i) => i !== index))}
                >
                  Pronto
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setDraft({
                      ...draft,
                      goals: draft.goals.filter((_, i) => i !== index),
                    });
                    setOpen(
                      open
                        .filter((i) => i !== index)
                        .map((i) => (i > index ? i - 1 : i)),
                    );
                  }}
                >
                  Tirar esta meta
                </button>
              </div>
            </fieldset>
          ) : (
            <div key={index} className="draft-card draft-goal">
              <div>
                <p className="draft-goal-title">{item.title}</p>
                {item.step.trim() && (
                  <p className="small muted">Primeiro passo: {item.step}</p>
                )}
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => setOpen([...open, index])}
              >
                Mudar
              </button>
            </div>
          ),
        )}
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setDraft({
              ...draft,
              goals: [...draft.goals, { title: "", step: "" }],
            });
            setOpen([...open, draft.goals.length]);
          }}
        >
          + Adicionar meta
        </button>
        {otherIdeas && (
          <label className="check-label small">
            <input
              type="checkbox"
              checked={keepIdeas}
              onChange={(event) => setKeepIdeas(event.target.checked)}
            />{" "}
            Guardar as outras ideias em Meus sonhos
          </label>
        )}
        <div className="inline-actions">
          <button disabled={pending || !draft.dream.trim()}>
            Está bom, salvar
          </button>
        </div>
        {canRedo &&
          (redo ? (
            <div className="draft-redo">
              <label>
                O que a IA deve mudar?
                <textarea
                  rows={2}
                  maxLength={500}
                  value={refinement}
                  disabled={pending}
                  placeholder="Ex.: Quero passos menores."
                  onChange={(event) => setRefinement(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="secondary"
                disabled={pending || !refinement.trim()}
                onClick={onRedo}
              >
                Refazer o plano
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="text-button"
              onClick={() => setRedo(true)}
            >
              Pedir outro plano à IA
            </button>
          ))}
        {feedback}
      </form>
    </section>
  );
}
