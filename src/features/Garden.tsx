import { useEffect, useRef, useState } from "react";
import { Droplets, Lock, Share2, Sparkles, Sprout } from "lucide-react";
import { renderGardenPicture } from "../data/gardenPicture";
import { shareImage, shareMessage } from "../data/share";
import { GardenScene, Plant, Pot } from "../components/GardenArt";
import { Feedback, Modal, PageTitle, type ScreenProps } from "../components/ui";
import {
  careStreak,
  gardenState,
  healthText,
  plants,
  pots,
  stageNames,
  stagePoints,
  unlocks,
  type GardenPlant,
  type GardenPot,
} from "../data/garden";
import { localDate } from "../data/model";
import { plantGarden, plantSeed, waterGarden } from "../data/garden";
import { useAction } from "../data/useAction";

/* A small plant still fills its thumbnail: the frame follows its height. */
const thumbHeights = [14, 24, 44, 70, 100, 120];
function thumbView(stage: number) {
  const height = thumbHeights[stage] ?? 120;
  const width = height * (64 / 70);
  return `${100 - width / 2} ${152 - height} ${width} ${height}`;
}

function healthMessage(health: string, away: number, caredToday: boolean) {
  if (caredToday) return "Você cuidou do seu jardim hoje. Volte amanhã!";
  if (health === "viva") return "Regue hoje para manter seu jardim viçoso.";
  if (health === "sede")
    return `Faz ${away} dias sem cuidado. Sua planta está com sede.`;
  return `Faz ${away} dias sem cuidado. Regue para ela voltar a ficar bonita.`;
}

/** Chooses a plant, then a pot. */
export function PlantPicker({
  title,
  intro,
  potChoices,
  skipPot = false,
  onClose,
  onDone,
}: {
  title: string;
  intro: string;
  potChoices: GardenPot[];
  skipPot?: boolean;
  onClose: () => void;
  onDone: (plant: GardenPlant, pot: GardenPot) => Promise<unknown>;
}) {
  const [plant, setPlant] = useState<GardenPlant>();
  const [pot, setPot] = useState<GardenPot>("terracota");
  const [step, setStep] = useState<"plant" | "pot">("plant");
  const action = useAction();
  const finish = (chosen: GardenPlant, chosenPot: GardenPot) =>
    void action.run(() => onDone(chosen, chosenPot));
  return (
    <Modal title={title} onClose={onClose}>
      <div className="garden-picker">
        {step === "plant" ? (
          <>
            <p>{intro}</p>
            <div
              className="garden-choices"
              role="radiogroup"
              aria-label="Tipo de planta"
            >
              {(Object.keys(plants) as GardenPlant[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  role="radio"
                  aria-checked={plant === key}
                  className="garden-choice"
                  onClick={() => setPlant(key)}
                >
                  <svg viewBox="40 40 120 120" aria-hidden="true">
                    <Plant plant={key} stage={5} x={100} y={150} scale={0.95} />
                  </svg>
                  <strong>{plants[key].name}</strong>
                  <span>{plants[key].note}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!plant || action.pending}
              onClick={() => (skipPot ? finish(plant!, pot) : setStep("pot"))}
            >
              {skipPot ? "Plantar" : "Escolher o vaso"}
            </button>
          </>
        ) : (
          <>
            <p>
              Agora escolha o vaso da sua {plants[plant!].name.toLowerCase()}.
            </p>
            <div className="garden-choices" role="radiogroup" aria-label="Vaso">
              {(Object.keys(pots) as GardenPot[]).map((key) => {
                const open = potChoices.includes(key);
                const unlock = unlocks.find(
                  (item) => item.id === pots[key].unlock,
                );
                return (
                  <button
                    type="button"
                    key={key}
                    role="radio"
                    aria-checked={pot === key}
                    disabled={!open}
                    className="garden-choice"
                    onClick={() => setPot(key)}
                  >
                    <svg viewBox="56 66 88 88" aria-hidden="true">
                      <Pot pot={key} x={100} y={110} />
                      <Plant plant={plant!} stage={0} x={100} y={110} />
                    </svg>
                    <strong>
                      {pots[key].name}{" "}
                      {!open && <Lock size={14} aria-label="bloqueado" />}
                    </strong>
                    {!open && unlock && <span>Conquista: {unlock.title}</span>}
                  </button>
                );
              })}
            </div>
            <div className="inline-actions">
              <button
                type="button"
                disabled={action.pending}
                onClick={() => finish(plant!, pot)}
              >
                <Sprout size={17} /> Plantar meu sonho
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setStep("plant")}
              >
                Voltar
              </button>
            </div>
          </>
        )}
        <Feedback action={action} />
      </div>
    </Modal>
  );
}

/** A conquest reached and not yet seen: a small party. */
export function GardenCelebration({ store }: ScreenProps) {
  const garden = store.data.garden;
  const state = gardenState(store.data);
  const [choosing, setChoosing] = useState(false);
  const unlock = state.fresh[0];
  if (!garden.plant || !unlock) return null;
  const seen = () =>
    store.mutate((data) => {
      if (!data.garden.seen.includes(unlock.id))
        data.garden.seen = [...data.garden.seen, unlock.id].slice(-80);
    });
  if (choosing)
    return (
      <PlantPicker
        title="Escolha uma planta nova"
        intro="Ela vai crescer no seu canteiro, ao lado da primeira."
        potChoices={state.pots}
        skipPot
        onClose={() => setChoosing(false)}
        onDone={(plant) =>
          store.mutate((data) => {
            plantSeed(data, plant);
            if (!data.garden.seen.includes(unlock.id))
              data.garden.seen = [...data.garden.seen, unlock.id].slice(-80);
          })
        }
      />
    );
  const choose = unlock.newPlant && state.plantsToChoose > 0;
  return (
    <PartyDialog key={unlock.id} onCancel={() => void seen()}>
      <div className="garden-confetti" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
      <div className="garden-party-card">
        <p className="eyebrow">NOVA CONQUISTA</p>
        <GardenScene
          plant={garden.plant}
          pot={garden.pot ?? "terracota"}
          stage={state.stage}
          beds={state.beds}
          level={state.level}
          health="viva"
          butterflies={state.butterflies}
          label={`Seu jardim agora: ${stageNames[state.stage]}`}
        />
        <h2 id="garden-party-title">{unlock.title}</h2>
        <p>{unlock.gift}</p>
        <div className="inline-actions">
          {choose ? (
            <button type="button" onClick={() => setChoosing(true)}>
              <Sprout size={17} /> Escolher a planta nova
            </button>
          ) : (
            <button type="button" onClick={() => void seen()}>
              <Sparkles size={17} /> Que lindo!
            </button>
          )}
        </div>
      </div>
    </PartyDialog>
  );
}

/** On top of any other window, so the party is seen first. */
function PartyDialog({
  onCancel,
  children,
}: {
  onCancel: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="garden-party"
      aria-labelledby="garden-party-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      {children}
    </dialog>
  );
}

/** The garden on the home: how it is, and a button to water it. */
export function GardenCard({
  store,
  today,
  onPlanted,
}: ScreenProps & { today: string; onPlanted?: () => void }) {
  const garden = store.data.garden;
  const state = gardenState(store.data, today);
  const action = useAction();
  const [picking, setPicking] = useState(false);
  if (!garden.plant)
    return (
      <section className="garden-card garden-card-empty">
        <svg viewBox="56 66 88 88" aria-hidden="true">
          <Pot pot="terracota" x={100} y={110} />
          <Plant plant="girassol" stage={0} x={100} y={110} />
        </svg>
        <div>
          <p className="eyebrow">MEU JARDIM DOS SONHOS</p>
          <h2>Plante o seu sonho</h2>
          <p>
            Escolha uma planta e um vaso. Ela cresce com cada passo e cada meta
            que você alcança.
          </p>
          <div className="inline-actions">
            <button type="button" onClick={() => setPicking(true)}>
              <Sprout size={17} /> Escolher minha planta
            </button>
            <a href="#/jardim/previa">Ver como o jardim cresce →</a>
          </div>
        </div>
        {picking && (
          <PlantPicker
            title="Plante o seu sonho"
            intro="Escolha a planta que vai crescer junto com o seu sonho."
            potChoices={state.pots}
            onClose={() => setPicking(false)}
            onDone={(plant, pot) =>
              plantGarden(store, plant, pot, today).then(() => {
                setPicking(false);
                onPlanted?.();
              })
            }
          />
        )}
      </section>
    );
  return (
    <section className="garden-card" data-health={state.health}>
      <a
        href="#/jardim"
        className="garden-card-art"
        aria-label="Abrir meu jardim"
      >
        <GardenScene
          plant={garden.plant}
          pot={garden.pot ?? "terracota"}
          stage={state.stage}
          beds={state.beds}
          level={state.level}
          health={state.health}
          butterflies={state.butterflies}
          label={`Meu jardim: ${stageNames[state.stage]}, ${healthText[state.health].toLowerCase()}`}
        />
      </a>
      <div>
        <p className="eyebrow">MEU JARDIM DOS SONHOS</p>
        <h2>{healthText[state.health]}</h2>
        <p>{healthMessage(state.health, state.away, state.caredToday)}</p>
        <div className="inline-actions">
          {state.caredToday ? (
            <span className="garden-done">
              <Droplets size={17} /> Regado hoje
            </span>
          ) : (
            <button
              type="button"
              disabled={action.pending}
              onClick={() =>
                void action.run(
                  () => waterGarden(store, today),
                  "Seu jardim foi regado. Até amanhã!",
                )
              }
            >
              <Droplets size={17} /> Regar meu jardim
            </button>
          )}
          <a href="#/jardim" className="button secondary">
            Ver meu jardim
          </a>
        </div>
        <Feedback action={action} />
      </div>
    </section>
  );
}

export function Garden({ store }: ScreenProps) {
  const today = localDate();
  const garden = store.data.garden;
  const state = gardenState(store.data, today);
  const streak = careStreak(store.data, today);
  const action = useAction();
  const [picking, setPicking] = useState<"plant" | "more" | null>(null);
  const hero = useRef<HTMLElement>(null);
  const share = useAction();
  return (
    <>
      <PageTitle eyebrow="MEU JARDIM DOS SONHOS" title="Meu jardim">
        Sua planta cresce com cada passo, meta e sonho que você alcança.
      </PageTitle>
      {!garden.plant ? (
        <GardenCard store={store} today={today} />
      ) : (
        <>
          <section
            className="garden-hero surface"
            data-health={state.health}
            ref={hero}
          >
            <GardenScene
              plant={garden.plant}
              pot={garden.pot ?? "terracota"}
              stage={state.stage}
              beds={state.beds}
              level={state.level}
              health={state.health}
              butterflies={state.butterflies}
              label={`Meu jardim: ${stageNames[state.stage]}, ${healthText[state.health].toLowerCase()}`}
            />
            <div className="garden-status">
              <p className="eyebrow">
                {state.level === "vaso"
                  ? "UM VASO"
                  : state.level === "canteiro"
                    ? "UM CANTEIRO"
                    : "UM JARDIM"}{" "}
                · {stageNames[state.stage].toUpperCase()}
              </p>
              <h2>{healthText[state.health]}</h2>
              <p>{healthMessage(state.health, state.away, state.caredToday)}</p>
              <p className="small muted">
                {streak === 1
                  ? "1 dia seguido de cuidado."
                  : `${streak} dias seguidos de cuidado.`}
              </p>
              {state.caredToday ? (
                <span className="garden-done">
                  <Droplets size={17} /> Regado hoje
                </span>
              ) : (
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() =>
                    void action.run(
                      () => waterGarden(store, today),
                      "Seu jardim foi regado. Até amanhã!",
                    )
                  }
                >
                  <Droplets size={17} /> Regar meu jardim
                </button>
              )}
              <Feedback action={action} />
              <button
                type="button"
                className="secondary"
                disabled={share.pending}
                onClick={() =>
                  void share.run(async () => {
                    const svg =
                      hero.current?.querySelector<SVGSVGElement>(
                        "svg.garden-scene",
                      );
                    if (!svg) return null;
                    const days = state.counts.days;
                    const picture = await renderGardenPicture(
                      svg,
                      `${plants[garden.plant!].name} · ${stageNames[state.stage]}`,
                      [
                        days === 1
                          ? "1 dia cuidando do meu sonho"
                          : `${days} dias cuidando do meu sonho`,
                        state.counts.steps === 1
                          ? "1 passo dado"
                          : `${state.counts.steps} passos dados`,
                      ],
                    );
                    return shareImage(
                      picture,
                      "meu-jardim-dos-sonhos.png",
                      "Olha como está o meu jardim dos sonhos 🌱",
                    );
                  }, shareMessage)
                }
              >
                <Share2 size={17} /> Compartilhar meu jardim
              </button>
              <Feedback action={share} />
            </div>
          </section>
          {state.seeds > 0 && (
            <section className="surface garden-new">
              <h2>
                {state.seeds === 1
                  ? "Você tem 1 semente para plantar"
                  : `Você tem ${state.seeds} sementes para plantar`}
              </h2>
              {state.plantsToChoose > 0 ? (
                <>
                  <p>
                    Ela começa pequenininha e cresce com os seus pontos de
                    cuidado.
                  </p>
                  <button type="button" onClick={() => setPicking("more")}>
                    <Sprout size={17} /> Plantar uma semente
                  </button>
                </>
              ) : (
                <p>
                  {state.level === "vaso"
                    ? "Guarde as sementes: quando você alcançar uma meta grande, o vaso vira canteiro e você pode plantar."
                    : "O canteiro está cheio. Guarde as sementes para quando o jardim crescer."}
                </p>
              )}
            </section>
          )}
          <section className="surface">
            <h2>Minhas plantas</h2>
            <ul className="garden-plants-list">
              {[
                {
                  key: "main",
                  plant: garden.plant!,
                  stage: state.stage,
                  points: state.points,
                },
                ...state.beds.map((bed, i) => ({ key: String(i), ...bed })),
              ].map((item) => {
                const needed = stagePoints[item.stage];
                const before = stagePoints[item.stage - 1] ?? 0;
                return (
                  <li key={item.key}>
                    <svg viewBox={thumbView(item.stage)} aria-hidden="true">
                      <Plant
                        plant={item.plant}
                        stage={item.stage}
                        x={100}
                        y={150}
                      />
                    </svg>
                    <div>
                      <h3>
                        {plants[item.plant].name} · {stageNames[item.stage]}
                      </h3>
                      {needed === undefined ? (
                        <p className="small">Florida! 🌼</p>
                      ) : (
                        <>
                          <p className="small">
                            {needed - item.points === 1
                              ? "Falta 1 ponto"
                              : `Faltam ${needed - item.points} pontos`}{" "}
                            para {stageNames[item.stage + 1]}.
                          </p>
                          <progress
                            value={Math.max(0, item.points - before)}
                            max={needed - before}
                            aria-label={`${plants[item.plant].name}: ${item.points} de ${needed} pontos`}
                          />
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="surface">
            <h2>Como cuidar</h2>
            <ul className="garden-rules">
              <li>
                <strong>Todo dia:</strong> regue o jardim, faça um passo ou
                escreva no diário. Qualquer um desses conta como cuidado.
              </li>
              <li>
                <strong>Sem cuidado:</strong> depois de 2 dias a planta fica com
                sede, depois de 3 murcha e depois de 5 seca. É só voltar a
                cuidar que ela se recupera.
              </li>
              <li>
                <strong>Pontos de cuidado:</strong> cada passo feito, dia no
                diário e dia regado vale 1 ponto. Uma meta pequena vale 3 e uma
                meta grande vale 5. Todas as plantas crescem com os pontos que
                você faz depois de plantá-las.
              </li>
              <li>
                <strong>Sementes:</strong> você ganha 1 semente por meta
                pequena, 1 a cada 7 dias de cuidado, 2 por meta grande e 3 por
                sonho realizado. Elas são plantadas no canteiro e nascem
                pequenininhas.
              </li>
              <li>
                <strong>O jardim cresce:</strong> com uma meta grande, o vaso
                vira canteiro. Com um sonho realizado, a sua primeira planta
                floresce e tudo vira um jardim.
              </li>
            </ul>
            <a href="#/jardim/previa">Ver como o jardim cresce →</a>
          </section>
          <section className="surface">
            <h2>Meu vaso</h2>
            <div className="garden-pots" role="radiogroup" aria-label="Vaso">
              {(Object.keys(pots) as GardenPot[]).map((key) => {
                const open = state.pots.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={garden.pot === key}
                    disabled={!open}
                    className="garden-choice garden-pot-choice"
                    onClick={() =>
                      void store.mutate((data) => {
                        data.garden.pot = key;
                      })
                    }
                  >
                    <svg viewBox="50 95 100 80" aria-hidden="true">
                      <Pot pot={key} x={100} y={110} />
                    </svg>
                    <span>
                      {pots[key].name}
                      {!open && <Lock size={13} aria-label=" bloqueado" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="surface">
            <h2>Conquistas</h2>
            <ol className="garden-unlocks">
              {unlocks.map((unlock) => {
                const done = state.reachedIds.has(unlock.id);
                const [value, total] = unlock.progress(state.counts);
                return (
                  <li key={unlock.id} data-reached={done || undefined}>
                    <span className="garden-unlock-icon" aria-hidden="true">
                      {done ? "✿" : <Lock size={16} />}
                    </span>
                    <div>
                      <h3>{unlock.title}</h3>
                      <p>{done ? unlock.gift : unlock.hint}</p>
                      {!done && (
                        <progress
                          max={total}
                          value={value}
                          aria-label={`${unlock.title}: ${value} de ${total}`}
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
      {picking === "more" && (
        <PlantPicker
          title="Escolha uma planta nova"
          intro="Ela vai crescer no seu canteiro, ao lado da primeira."
          potChoices={state.pots}
          skipPot
          onClose={() => setPicking(null)}
          onDone={(plant) =>
            store
              .mutate((data) => {
                plantSeed(data, plant);
              })
              .then(() => setPicking(null))
          }
        />
      )}
    </>
  );
}
