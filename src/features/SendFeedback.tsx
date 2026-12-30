import { Bug, Lightbulb, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Feedback, PageTitle } from "../components/ui";
import {
  feedbackAvailable,
  feedbackMaxLength,
  sendFeedback,
  supportEmail,
  type FeedbackKind,
} from "../data/feedback";
import { useAction } from "../data/useAction";

const kinds = {
  erro: {
    icon: Bug,
    label: "Algo deu errado",
    question: "O que aconteceu?",
    hint: "Conte em que tela você estava e o que tocou antes do problema.",
    thanks: "Mensagem enviada. Obrigado por avisar! Vamos olhar isso.",
  },
  sugestao: {
    icon: Lightbulb,
    label: "Tenho uma ideia",
    question: "Qual é a sua ideia?",
    hint: "Conte o que você gostaria de fazer no app e como isso ajudaria.",
    thanks: "Mensagem enviada. Obrigado pela ideia!",
  },
} as const;

/** Where people report a problem or suggest something for the app. */
export function SendFeedback({ email }: { email?: string }) {
  const action = useAction();
  const [kind, setKind] = useState<FeedbackKind>("erro");
  const [message, setMessage] = useState("");
  const chosen = kinds[kind];
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) return;
    void action
      .run(() => sendFeedback(kind, message), chosen.thanks)
      .then((sent) => {
        if (sent) setMessage("");
      });
  }
  const mail = (
    <a
      href={`mailto:${supportEmail}?subject=${encodeURIComponent("Mural dos Sonhos: erro ou sugestão")}`}
    >
      {supportEmail}
    </a>
  );
  return (
    <>
      <PageTitle eyebrow="FALE COM A GENTE" title="Erros e sugestões">
        Algo não funcionou ou faltou alguma coisa? Conte para a gente.
      </PageTitle>
      {feedbackAvailable ? (
        <form className="surface feedback-form" onSubmit={submit}>
          <fieldset className="theme-options feedback-kinds">
            <legend className="sr-only">Tipo de mensagem</legend>
            {(Object.keys(kinds) as FeedbackKind[]).map((value) => {
              const { icon: Icon, label } = kinds[value];
              return (
                <label key={value}>
                  <input
                    type="radio"
                    name="feedback-kind"
                    checked={kind === value}
                    onChange={() => setKind(value)}
                  />
                  <Icon size={19} aria-hidden="true" />
                  <strong>{label}</strong>
                </label>
              );
            })}
          </fieldset>
          <label htmlFor="feedback-message">{chosen.question}</label>
          <textarea
            id="feedback-message"
            aria-describedby="feedback-hint"
            rows={6}
            maxLength={feedbackMaxLength}
            required
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <p className="small muted" id="feedback-hint">
            {chosen.hint}
          </p>
          <Feedback action={action} />
          <button disabled={action.pending || !message.trim()}>
            <Send size={17} aria-hidden="true" />
            {action.pending ? "Enviando…" : "Enviar"}
          </button>
          <p className="small muted">
            Vão junto o seu e-mail{email ? ` (${email})` : ""}, para podermos
            responder, a versão do app, o navegador e o tamanho da tela. Seus
            sonhos, fotos e diário não são enviados.
          </p>
          <p className="small muted">Prefere e-mail? {mail}</p>
        </form>
      ) : (
        <section className="surface">
          <p>Escreva para {mail}. Conte o que aconteceu ou qual é a ideia.</p>
        </section>
      )}
    </>
  );
}
