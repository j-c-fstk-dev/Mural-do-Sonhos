import { Check } from "lucide-react";
import type { Workspace } from "../data/model";

import { hideFirstSteps } from "../data/firstSteps";

type Step = {
  id: string;
  title: string;
  hint: string;
  done: boolean;
  /** A link, or a button that does it here. */
  href?: string;
  onClick?: () => void;
  action: string;
};

/**
 * The first things to do in the app, in order, with the next one in
 * evidence. It leaves the home once everything is done, or when hidden.
 */
export function FirstSteps({
  data,
  hasMural,
  onPlant,
  onHide,
}: {
  data: Workspace;
  hasMural: boolean;
  onPlant: () => void;
  onHide: () => void;
}) {
  const steps: Step[] = [
    {
      id: "plan",
      title: "Montar o seu plano",
      hint: "Seu sonho, dividido em etapas e passos.",
      done: data.goals.length > 0,
      href: "#/jornada",
      action: "Montar",
    },
    {
      id: "plant",
      title: "Plantar a semente do seu jardim",
      hint: "Ela cresce a cada passo que você faz.",
      done: !!data.garden.plant,
      onClick: onPlant,
      action: "Plantar",
    },
    {
      id: "mural",
      title: "Montar o seu mural",
      hint: "Fotos que lembram o que você quer viver.",
      done: hasMural,
      href: "#/mural",
      action: "Montar mural",
    },
    {
      id: "step",
      title: "Fazer o primeiro passo",
      hint: "Quando fizer, toque em “Já fiz”, no cartão de cima.",
      done: data.tasks.some((task) => task.status === "done"),
      href: "#first-step",
      action: "Ver o passo",
    },
    {
      id: "diary",
      title: "Escrever no diário",
      hint: "Uma foto e algumas palavras sobre o seu dia.",
      done: data.diary.length > 0,
      href: "#/diario",
      action: "Escrever",
    },
  ];
  const count = steps.filter((step) => step.done).length;
  if (count === steps.length) return null;
  const next = steps.find((step) => !step.done)!;
  return (
    <section className="first-steps" aria-labelledby="first-steps-title">
      <div className="first-steps-heading">
        <div>
          <span className="eyebrow">SEU COMEÇO</span>
          <h2 id="first-steps-title">Seus primeiros passos</h2>
        </div>
        <span className="first-steps-count">
          {count} de {steps.length}
        </span>
      </div>
      <div
        className="first-steps-bar"
        role="progressbar"
        aria-label="Primeiros passos feitos"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={count}
      >
        <span style={{ width: `${(count / steps.length) * 100}%` }} />
      </div>
      <ol>
        {steps.map((step) => (
          <li
            key={step.id}
            className={
              step.done
                ? "first-step done"
                : step === next
                  ? "first-step next"
                  : "first-step"
            }
          >
            <span className="first-step-mark" aria-hidden="true">
              {step.done ? <Check size={15} /> : steps.indexOf(step) + 1}
            </span>
            <div>
              <strong>
                {step.title}
                {step.done && <span className="sr-only"> (feito)</span>}
              </strong>
              {step === next && <p>{step.hint}</p>}
            </div>
            {step === next &&
              (step.onClick ? (
                <button type="button" onClick={step.onClick}>
                  {step.action}
                </button>
              ) : (
                <a
                  className="button"
                  href={step.href}
                  onClick={
                    step.href?.startsWith("#first")
                      ? (event) => {
                          event.preventDefault();
                          document
                            .getElementById(step.href!.slice(1))
                            ?.scrollIntoView({ behavior: "smooth" });
                        }
                      : undefined
                  }
                >
                  {step.action}
                </a>
              ))}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="text-button first-steps-hide"
        onClick={() => {
          hideFirstSteps();
          onHide();
        }}
      >
        Esconder esta lista
      </button>
    </section>
  );
}
