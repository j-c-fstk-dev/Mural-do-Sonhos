import { Check, ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { Menu } from "../components/Menu";
import { TrailProgress } from "../components/TrailProgress";
import {
  Feedback,
  Modal,
  PageTitle,
  Submit,
  type ScreenProps,
} from "../components/ui";
import { formatDate } from "../data/dates";
import {
  allDreams,
  focusDream,
  keepDreamGoing,
  maintenanceGoal,
  removeDream,
  setDreamAchieved,
  stopKeepingDream,
} from "../data/dreams";
import { changeTask, localDate, now } from "../data/model";
import { dreamTrail, timeText } from "../data/trail";
import { useAction } from "../data/useAction";
import { Commitment } from "./Commitment";
import { DreamMural } from "./DreamMural";
import { Routine } from "./Routine";
import { TrailArt } from "../components/TrailArt";
import { StagePlant } from "./StagePlant";
import { TrailMap } from "./TrailMap";
import { TrailSheets, type Sheet } from "./TrailSheets";
import { TrailTour } from "./TrailTour";

type Dream = ReturnType<typeof allDreams>[number];
type Window = "tour" | "dreams" | "edit" | "mural" | "promise" | "party";

/** Meus sonhos: the path to one dream, with the step of now at hand. */
export function Plan({
  store,
  viewDream,
}: ScreenProps & { viewDream?: string }) {
  const [viewId, setViewId] = useState(viewDream);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [extra, setExtra] = useState<Window | null>(null);
  const [promising, setPromising] = useState(false);
  const [planKeep, setPlanKeep] = useState(false);
  const action = useAction();
  const dreams = allDreams(store.data);
  const focused = focusDream(store.data);
  const shown = dreams.find((item) => item.id === viewId) ?? focused;
  const trail = dreamTrail(store.data, shown);
  const keepGoal = maintenanceGoal(store.data, shown);
  const achieved = !!shown.achieved_at;
  const close = () => setExtra(null);
  const change = (work: Parameters<typeof store.mutate>[0], message = "") =>
    action.run(() => store.mutate(work), message);

  if (promising)
    return (
      <Commitment
        dream={shown.description}
        why={shown.why}
        obstacle={
          shown.commitment?.obstacle ?? trail.stage?.goal.obstacle ?? ""
        }
        planB={shown.commitment?.plan_b}
        time={shown.available_time}
        onBack={() => setPromising(false)}
        onSeal={(promise) =>
          store
            .mutate((data) => {
              const dream = allDreams(data).find(
                (item) => item.id === shown.id,
              );
              if (dream) dream.commitment = { made_at: now(), ...promise };
            })
            .then(() => {
              setPromising(false);
              setExtra("promise");
            })
        }
      />
    );

  const achieve = () =>
    void change((data) => setDreamAchieved(data, shown.id, true)).then((ok) => {
      if (ok) setExtra("party");
    });
  const finish = (id: string) =>
    void change((data) => changeTask(data, id, { status: "done" })).then(
      (ok) => {
        if (ok) setSheet({ kind: "step", id, done: true });
      },
    );
  const startKeeping = () =>
    void change((data) => void keepDreamGoing(data, shown.id)).then((ok) => {
      if (ok) {
        setPlanKeep(true);
        close();
      }
    });

  const menu = (
    <Menu label="Opções do sonho">
      {(closeMenu) => {
        const item = (label: string, run: () => void, danger = false) => (
          <button
            type="button"
            className={danger ? "danger" : undefined}
            disabled={action.pending}
            onClick={() => {
              closeMenu();
              run();
            }}
          >
            {label}
          </button>
        );
        return (
          <>
            {item("Como funciona a trilha", () => setExtra("tour"))}
            {item("Editar meu sonho", () => setExtra("edit"))}
            {!shown.archived &&
              item("Meu compromisso", () =>
                shown.commitment ? setExtra("promise") : setPromising(true),
              )}
            {!shown.archived && !achieved && (
              <>
                {item("Nova etapa", () =>
                  setSheet({ kind: "newStage", dreamId: shown.id }),
                )}
                <a href={`#/novo-sonho/${shown.id}`} onClick={closeMenu}>
                  Refazer o caminho
                </a>
              </>
            )}
            {item("Página do mural", () => setExtra("mural"))}
            <a href="#/novo-sonho" onClick={closeMenu}>
              Novo sonho
            </a>
            {!shown.archived &&
              shown.id !== focused.id &&
              item(
                "Mostrar no Início",
                () =>
                  void change((data) => {
                    data.focus_dream_id = shown.id;
                  }, "Este sonho aparece no Início agora."),
              )}
            {!shown.archived &&
              item(achieved ? "Reabrir sonho" : "Realizei este sonho", () =>
                achieved
                  ? void change((data) =>
                      setDreamAchieved(data, shown.id, false),
                    )
                  : achieve(),
              )}
            {item(
              shown.archived ? "Retomar sonho" : "Pausar sonho",
              () =>
                void change((data) => {
                  const dream = allDreams(data).find(
                    (one) => one.id === shown.id,
                  );
                  if (dream) dream.archived = !dream.archived;
                  if (dream?.archived && data.focus_dream_id === shown.id)
                    data.focus_dream_id = null;
                }),
            )}
            {item(
              "Excluir sonho",
              () => {
                if (
                  confirm(
                    "Apagar este sonho, suas etapas e seus passos? As fotos do mural ficam guardadas.",
                  )
                )
                  void change((data) => removeDream(data, shown.id));
              },
              true,
            )}
          </>
        );
      }}
    </Menu>
  );

  const windows = (
    <>
      <TrailSheets
        store={store}
        sheet={sheet}
        open={setSheet}
        onClose={() => setSheet(null)}
      />
      {extra === "tour" && <TrailTour onClose={close} />}
      {extra === "edit" && (
        <EditDream store={store} dream={shown} onClose={close} />
      )}
      {extra === "mural" && (
        <Modal title="Página do mural" onClose={close}>
          <p>
            A página ligada ao sonho do Início aparece lá todo dia, para te
            inspirar.
          </p>
          <DreamMural store={store} dreamId={shown.id} />
        </Modal>
      )}
      {extra === "dreams" && (
        <Modal title="Meus sonhos" onClose={close}>
          <ul className="dream-list">
            {dreams
              .filter((item) => item.description || dreams.length === 1)
              .map((item) => {
                const path = dreamTrail(store.data, item);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={item.id === shown.id || undefined}
                      onClick={() => {
                        setViewId(item.id);
                        close();
                      }}
                    >
                      <strong>{item.description}</strong>
                      <span>
                        {item.archived
                          ? "Pausado"
                          : item.achieved_at
                            ? "Realizado"
                            : path.stages.length
                              ? `${path.done} de ${path.total} passos`
                              : "Sem caminho ainda"}
                      </span>
                      <TrailProgress trail={path} />
                    </button>
                  </li>
                );
              })}
          </ul>
          <a className="button secondary" href="#/novo-sonho">
            <Plus size={17} /> Novo sonho
          </a>
        </Modal>
      )}
      {extra === "promise" && shown.commitment && (
        <Modal title="Meu compromisso" onClose={close}>
          <p className="small muted">
            Feito em {formatDate(localDate(new Date(shown.commitment.made_at)))}
          </p>
          <dl className="commitment-list">
            {[
              ["Meu sonho", shown.description],
              ["Por que importa", shown.why],
              ["Meu tempo", shown.available_time],
              ["Se ficar difícil", shown.commitment.plan_b],
            ]
              .filter(([, text]) => text)
              .map(([label, text]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
          </dl>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              close();
              setPromising(true);
            }}
          >
            Fazer de novo
          </button>
        </Modal>
      )}
      {extra === "party" && (
        <Modal title="Sonho realizado!" className="step-party" onClose={close}>
          <div className="garden-confetti" aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} style={{ "--i": i } as React.CSSProperties} />
            ))}
          </div>
          <TrailArt piece="portal-sonho" className="party-gate" />
          <p>
            Parabéns! Você realizou “{shown.description}”. Cada passo contou.
          </p>
          <p>
            <strong>Esse sonho precisa continuar acontecendo?</strong> Por
            exemplo: praticar um instrumento ou se exercitar.
          </p>
          <div className="sheet-actions">
            <button
              type="button"
              disabled={action.pending}
              onClick={startKeeping}
            >
              Sim, quero manter com uma rotina
            </button>
            <button type="button" className="secondary" onClick={close}>
              Não, foi uma conquista
            </button>
          </div>
        </Modal>
      )}
    </>
  );

  // No dream yet, or a dream without a path.
  if (!trail.stages.length)
    return (
      <>
        <PageTitle eyebrow="MEU PLANO" title="Meus sonhos" />
        <section className="surface trail-empty">
          {(shown.description || dreams.length > 1) && (
            <div className="trail-empty-menu">
              {dreams.length > 1 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setExtra("dreams")}
                >
                  Meus sonhos <ChevronDown size={16} />
                </button>
              )}
              {menu}
            </div>
          )}
          <StagePlant store={store} number={1} stage={2} />
          <h2>{shown.description || "Qual é o seu sonho?"}</h2>
          {shown.archived ? (
            <p>Este sonho está pausado.</p>
          ) : achieved ? (
            <p>Sonho realizado.</p>
          ) : (
            <>
              <p>
                Responda algumas perguntas e receba o caminho inteiro, dividido
                em etapas e passos pequenos.
              </p>
              <a
                className="button"
                href={
                  shown.description
                    ? `#/novo-sonho/${shown.id}`
                    : "#/novo-sonho"
                }
              >
                {shown.description ? "Montar o caminho" : "Contar meu sonho"}
              </a>
              <button
                type="button"
                className="text-button"
                onClick={() => setExtra("tour")}
              >
                Ver como funciona
              </button>
            </>
          )}
          <Feedback action={action} />
        </section>
        {windows}
      </>
    );

  const { stage, step } = trail;
  return (
    <div className="trail-screen">
      <header className="trail-card">
        <StagePlant
          store={store}
          number={stage?.number ?? trail.stages.length}
          stage={
            stage
              ? Math.max(
                  1,
                  Math.floor(
                    (stage.done / Math.max(1, stage.steps.length)) * 4,
                  ),
                )
              : 5
          }
        />
        <div className="trail-card-main">
          <h1 tabIndex={-1}>
            {dreams.length > 1 ? (
              <button type="button" onClick={() => setExtra("dreams")}>
                <span>{shown.description}</span>
                <ChevronDown size={18} aria-label="Trocar de sonho" />
              </button>
            ) : (
              <span>{shown.description}</span>
            )}
          </h1>
          <TrailProgress trail={trail} />
          <p>
            <strong>
              {shown.archived
                ? "Pausado"
                : achieved
                  ? "Realizado"
                  : stage
                    ? `Etapa ${stage.number} de ${trail.stages.length}`
                    : "Etapas conquistadas"}
            </strong>
            <span>
              {trail.done} de {trail.total}{" "}
              {trail.total === 1 ? "passo" : "passos"}
            </span>
          </p>
        </div>
        {menu}
      </header>
      <Feedback action={action} />
      {achieved && (
        <section className="surface dream-outcome is-achieved">
          <h2>
            Você realizou este sonho em{" "}
            {formatDate(localDate(new Date(shown.achieved_at!)))}
          </h2>
          {keepGoal ? (
            <>
              <p>Para manter o sonho vivo, siga a rotina.</p>
              <Routine
                key={keepGoal.id}
                store={store}
                goal={keepGoal}
                startPlanning={planKeep}
              />
              <button
                type="button"
                className="text-button"
                disabled={action.pending}
                onClick={() => {
                  if (
                    confirm(
                      "Parar a rotina deste sonho? As sessões feitas ficam no histórico.",
                    )
                  )
                    void change((data) => stopKeepingDream(data, shown.id));
                }}
              >
                Parar a rotina
              </button>
            </>
          ) : (
            !shown.archived && (
              <button
                type="button"
                className="secondary"
                disabled={action.pending}
                onClick={startKeeping}
              >
                Criar rotina para manter
              </button>
            )
          )}
        </section>
      )}
      <TrailMap
        key={shown.id}
        store={store}
        trail={trail}
        dream={shown.description}
        achieved={achieved}
        paused={shown.archived}
        open={setSheet}
        onDream={() => setExtra("edit")}
        onNewStage={() => setSheet({ kind: "newStage", dreamId: shown.id })}
      />
      {!achieved && (
        <section className="trail-now" aria-label="O que fazer agora">
          {shown.archived ? (
            <>
              <p className="trail-now-title">Este sonho está pausado</p>
              <button
                type="button"
                disabled={action.pending}
                onClick={() =>
                  void change((data) => {
                    const dream = allDreams(data).find(
                      (one) => one.id === shown.id,
                    );
                    if (dream) dream.archived = false;
                  })
                }
              >
                Retomar sonho
              </button>
            </>
          ) : step ? (
            <>
              <p className="trail-now-label">
                Faça agora
                {step.minutes ? `: leva ${timeText(step.minutes)}` : ""}
              </p>
              <p className="trail-now-title">{step.title}</p>
              <div className="trail-now-pair">
                <button
                  type="button"
                  className="done-button"
                  disabled={action.pending}
                  onClick={() => finish(step.id)}
                >
                  <Check size={18} /> Já fiz
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSheet({ kind: "step", id: step.id })}
                >
                  Como faço?
                </button>
              </div>
            </>
          ) : stage ? (
            <>
              <p className="trail-now-label">Fim da etapa {stage.number}</p>
              <p className="trail-now-title">
                Você conquistou “{stage.goal.title}”?
              </p>
              <button
                type="button"
                className="done-button"
                onClick={() => setSheet({ kind: "check", id: stage.goal.id })}
              >
                Conferir a etapa
              </button>
            </>
          ) : (
            <>
              <p className="trail-now-label">Todas as etapas conquistadas</p>
              <p className="trail-now-title">Você realizou este sonho?</p>
              <div className="trail-now-pair">
                <button
                  type="button"
                  className="done-button"
                  disabled={action.pending}
                  onClick={achieve}
                >
                  <Check size={18} /> Sim, realizei!
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    setSheet({ kind: "newStage", dreamId: shown.id })
                  }
                >
                  Ainda falta algo
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {windows}
    </div>
  );
}

function EditDream({
  store,
  dream,
  onClose,
}: ScreenProps & { dream: Dream; onClose: () => void }) {
  const [text, setText] = useState(dream.description);
  const [why, setWhy] = useState(dream.why);
  const [time, setTime] = useState(dream.available_time);
  const action = useAction();
  return (
    <Modal title="Meu sonho" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run(() =>
              store.mutate((data) => {
                const target = allDreams(data).find(
                  (item) => item.id === dream.id,
                );
                if (!target) throw new Error("Sonho indisponível.");
                Object.assign(target, {
                  description: text.trim(),
                  why: why.trim(),
                  available_time: time.trim(),
                  updated_at: now(),
                });
              }),
            )
            .then((ok) => {
              if (ok) onClose();
            });
        }}
      >
        <label>
          O que você quer fazer um dia?
          <textarea
            required
            rows={3}
            maxLength={4000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <label>
          Por que ele é importante? <span className="muted">(opcional)</span>
          <textarea
            rows={2}
            maxLength={800}
            value={why}
            onChange={(event) => setWhy(event.target.value)}
          />
        </label>
        <label>
          Quanto tempo você tem para ele?{" "}
          <span className="muted">(opcional)</span>
          <input
            maxLength={800}
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
        <Feedback action={action} />
        <Submit pending={action.pending}>Salvar sonho</Submit>
      </form>
    </Modal>
  );
}
