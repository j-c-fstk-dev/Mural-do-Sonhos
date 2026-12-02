import { useState } from "react";
import { Modal } from "../components/ui";

const activities = ["desenhar", "ler", "ouvir música", "dançar"];
const days = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];
const sections = [
  "Meus sonhos",
  "Minhas metas",
  "Meu próximo passo",
  "Meu progresso",
];
const steps = [
  { section: 0, title: "Escolha algo de que você gosta" },
  { section: 1, title: "Transforme o sonho em metas" },
  { section: 2, title: "Experimente marcar um passo" },
  { section: 1, title: "Planeje uma atividade que se repete" },
  { section: 2, title: "Registre sua primeira sessão" },
  { section: 3, title: "Veja o que você fez" },
];

export function PlanTour({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [activity, setActivity] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [week, setWeek] = useState(false);
  const step = steps[index];
  const next = () => setIndex(index + 1);
  return (
    <Modal title="Aprenda a montar seu plano" onClose={onClose}>
      <p className="small muted">
        Etapa {index + 1} de {steps.length} · Este exemplo é só para praticar.
      </p>
      <ol className="plan-tour-sections" aria-label="Seções de Metas e sonhos">
        {sections.map((section, i) => (
          <li
            key={section}
            aria-current={i === step.section ? "step" : undefined}
          >
            {section}
          </li>
        ))}
      </ol>
      <div className="plan-tour-example" aria-live="polite">
        <h3>{step.title}</h3>
        {index === 0 && (
          <>
            <p>
              Um sonho é algo que você quer para sua vida. Vamos praticar com
              “Ter mais tempo para fazer algo de que gosto”.
            </p>
            <div className="inline-actions">
              {activities.map((item) => (
                <button
                  key={item}
                  onClick={() => {
                    setActivity(item);
                    next();
                  }}
                >
                  {item.charAt(0).toUpperCase() + item.slice(1)}
                </button>
              ))}
            </div>
          </>
        )}
        {index === 1 && (
          <>
            <p>
              <strong>Meta maior</strong> · Ter um momento para {activity} toda
              semana.
            </p>
            <p>
              <strong>Meta pequena</strong> ·{" "}
              {activity.charAt(0).toUpperCase() + activity.slice(1)} duas vezes
              nesta semana.
            </p>
            <p>
              <strong>Como vou saber que consegui?</strong> Quando eu fizer isso
              em dois dias diferentes.
            </p>
            <button onClick={next}>Ver meu primeiro passo</button>
          </>
        )}
        {index === 2 && (
          <>
            <p>
              Um passo é algo que você faz uma vez. Seu primeiro passo de
              exemplo é escolher o que vai usar ou fazer nesses momentos.
            </p>
            <button onClick={next}>Marcar passo como feito</button>
          </>
        )}
        {index === 3 && (
          <>
            <p>
              Vai repetir uma atividade em vários dias? Use{" "}
              <strong>Planejar sessões</strong>. Escolha dois dias para{" "}
              {activity} por 10 minutos.
            </p>
            <fieldset className="plan-tour-days">
              <legend>Dias das sessões</legend>
              {days.map((day) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    checked={selected.includes(day)}
                    disabled={selected.length === 2 && !selected.includes(day)}
                    onChange={() =>
                      setSelected(
                        selected.includes(day)
                          ? selected.filter((item) => item !== day)
                          : [...selected, day],
                      )
                    }
                  />
                  {day}
                </label>
              ))}
            </fieldset>
            <button disabled={selected.length !== 2} onClick={next}>
              Salvar sessões de exemplo
            </button>
          </>
        )}
        {index === 4 && (
          <>
            <p>
              Imagine que você conseguiu {activity} por 10 minutos na{" "}
              {days.find((day) => selected.includes(day))?.toLowerCase()}.
              Registre como foi.
            </p>
            <label>
              Como foi? <span className="muted">(opcional)</span>
              <textarea
                rows={2}
                maxLength={240}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ex.: depois do lanche foi mais fácil."
              />
            </label>
            <button onClick={next}>Registrar sessão feita</button>
          </>
        )}
        {index === 5 && (
          <>
            <p>
              <strong>1 de 2 sessões feitas</strong> · Falta mais um dia para
              alcançar a meta pequena.
            </p>
            <h4>{week ? "Relatório da semana" : "Relatório do dia"}</h4>
            <p>Você conseguiu {activity} por 10 minutos.</p>
            {note.trim() && (
              <p>
                <strong>Como foi?</strong> {note.trim()}
              </p>
            )}
            {week ? (
              <>
                <p>
                  Um próximo passo pode ser reservar o mesmo horário no outro
                  dia que você escolheu.
                </p>
                <button onClick={onCreate}>Criar meu sonho</button>
              </>
            ) : (
              <button onClick={() => setWeek(true)}>
                Ver relatório da semana
              </button>
            )}
          </>
        )}
      </div>
      <button className="text-button" onClick={onClose}>
        Pular tutorial
      </button>
    </Modal>
  );
}
