import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppFlower } from "../components/AppFlower";
import { Feedback } from "../components/ui";
import { UNKNOWN } from "../data/trail";
import { useAction } from "../data/useAction";

const HOLD = 2000;
const RING = 2 * Math.PI * 54;
const plans = [
  "Faço só 5 minutos",
  "Peço ajuda a alguém",
  "Deixo o passo menor",
  "Recomeço no dia seguinte",
];

/** A round button the person holds until its ring closes. */
function HoldToSeal({
  disabled,
  onSealed,
}: {
  disabled: boolean;
  onSealed: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [hint, setHint] = useState(false);
  const frame = useRef(0);
  const started = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function start() {
    if (disabled || started.current) return;
    setHint(false);
    started.current = performance.now();
    const tick = () => {
      const part = Math.min(1, (performance.now() - started.current) / HOLD);
      setProgress(part);
      if (part < 1) frame.current = requestAnimationFrame(tick);
      else {
        started.current = 0;
        navigator.vibrate?.(60);
        onSealed();
      }
    };
    frame.current = requestAnimationFrame(tick);
  }
  function stop() {
    if (!started.current) return;
    cancelAnimationFrame(frame.current);
    started.current = 0;
    setProgress(0);
    setHint(true);
  }
  return (
    <div className="seal">
      <button
        type="button"
        className="seal-button"
        aria-label="Eu me comprometo"
        disabled={disabled}
        data-holding={progress > 0 || undefined}
        aria-describedby="seal-hint"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key !== " " && event.key !== "Enter") return;
          event.preventDefault();
          start();
        }}
        onKeyUp={(event) => {
          if (event.key === " " || event.key === "Enter") stop();
        }}
        onBlur={stop}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" className="seal-track" />
          <circle
            cx="60"
            cy="60"
            r="54"
            className="seal-ring"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - progress)}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <span className="seal-waves" aria-hidden="true">
          <i />
          <i />
        </span>
        <span className="seal-flower">
          <AppFlower />
        </span>
      </button>
      <p id="seal-hint" role="status">
        {hint
          ? "Quase! Não solte antes de o círculo fechar."
          : `Pressione por ${HOLD / 1000} segundos para firmar o seu compromisso.`}
      </p>
    </div>
  );
}

/** The end of the interview: the person promises the dream to themself. */
export function Commitment({
  dream,
  why,
  obstacle: told,
  planB = "",
  time,
  onSeal,
  onBack,
}: {
  dream: string;
  why: string;
  obstacle: string;
  planB?: string;
  time: string;
  onSeal: (promise: { obstacle: string; plan_b: string }) => Promise<unknown>;
  onBack: () => void;
}) {
  const known = (value: string) => (value === UNKNOWN ? "" : value);
  const [plan, setPlan] = useState(planB);
  const action = useAction();
  const seal = () =>
    void action.run(() =>
      onSeal({ obstacle: known(told), plan_b: plan.trim().slice(0, 300) }),
    );
  return (
    <section className="journey commitment">
      <p className="eyebrow">SEU COMPROMISSO</p>
      <h1 tabIndex={-1}>Um combinado com você</h1>
      <p className="commitment-dream">{dream}</p>
      <dl className="commitment-list">
        {known(why) && (
          <div>
            <dt>Por que importa</dt>
            <dd>{why}</dd>
          </div>
        )}
        {known(time) && (
          <div>
            <dt>Meu tempo</dt>
            <dd>{time}</dd>
          </div>
        )}
        <div>
          <dt>Se ficar difícil</dt>
          <dd>
            {known(told) && <p>O que pode atrapalhar: {told}</p>}
            <div className="commitment-chips">
              {plans.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={plan === item}
                  onClick={() => setPlan(plan === item ? "" : item)}
                >
                  {plan === item && <Check size={14} aria-hidden="true" />}
                  {item}
                </button>
              ))}
            </div>
            <label>
              Ou escreva o que você vai fazer
              <input
                maxLength={300}
                value={plan}
                onChange={(event) => setPlan(event.target.value)}
              />
            </label>
          </dd>
        </div>
      </dl>
      <HoldToSeal disabled={action.pending} onSealed={seal} />
      <Feedback action={action} />
      <div className="commitment-end">
        <button type="button" className="text-button" onClick={onBack}>
          Voltar ao caminho
        </button>
        <button
          type="button"
          className="text-button"
          disabled={action.pending}
          onClick={seal}
        >
          Confirmar com um toque
        </button>
      </div>
    </section>
  );
}
