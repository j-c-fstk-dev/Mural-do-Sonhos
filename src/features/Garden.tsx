import { Celebrate, GardenShine } from "../components/Celebrate";
import { useEffect, useRef, useState } from "react";
import { Droplets, Lock, Share2, Sparkles, Sprout } from "lucide-react";
import { renderGardenPicture } from "../data/gardenPicture";
import { shareImage, shareMessage } from "../data/share";
import { GardenScene, Plant, Pot } from "../components/GardenArt";
import { Feedback, Modal, type ScreenProps } from "../components/ui";
import {
  bedPlaces,
  careStreak,
  decor,
  gardenSign,
  gardenState,
  signMaxLength,
  signWords,
  healthText,
  plants,
  pots,
  stageNames,
  stagePoints,
  unlocks,
  type GardenDecor,
  type GardenPlant,
  type GardenPot,
} from "../data/garden";
import { localDate } from "../data/model";
import { plantGarden, plantSeed, waterGarden } from "../data/garden";
import { useAction } from "../data/useAction";
import { gardenPreviewEnabled } from "../data/gardenPreview";

/** The word on the little sign: a ready one, or one of the person's own. */
function SignPicker({ store }: { store: ScreenProps["store"] }) {
  const current = gardenSign(store.data);
  const [own, setOwn] = useState(signWords.includes(current) ? "" : current);
  const save = (word: string) =>
    void store.mutate((data) => {
      data.garden.sign = word.trim().slice(0, signMaxLength) || null;
    });
  return (
    <div className="garden-sign-picker">
      <h3>Palavra da plaquinha</h3>
      <div
        className="garden-sign-words"
        role="radiogroup"
        aria-label="Palavra da plaquinha"
      >
        {signWords.map((word) => (
          <button
            key={word}
            type="button"
            role="radio"
            aria-checked={current === word}
            className="chip"
            onClick={() => save(word)}
          >
            {word}
          </button>
        ))}
      </div>
      <form
        className="garden-sign-own"
        onSubmit={(event) => {
          event.preventDefault();
          if (own.trim()) save(own);
        }}
      >
        <label>
          Ou escreva a sua (até {signMaxLength} letras)
          <input
            value={own}
            maxLength={signMaxLength}
            onChange={(event) => setOwn(event.target.value)}
            placeholder="Ex.: Família"
          />
        </label>
        <button type="submit" className="secondary" disabled={!own.trim()}>
          Usar
        </button>
      </form>
    </div>
  );
}

/** The ground of the garden, for choosing where a new plant goes. */
function groundOf(state: ReturnType<typeof gardenState>): Ground {
  return state.plantsToChoose || !state.swapPlaces.length
    ? { level: state.level, beds: state.beds, open: state.openPlaces }
    : {
        level: state.level,
        beds: state.beds,
        open: state.swapPlaces,
        swap: true,
      };
}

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

/** The ground to plant in: which places it has and what grows in each. */
type Ground = {
  level: "vaso" | "canteiro" | "jardim";
  beds: { plant: GardenPlant; slot: number }[];
  open: number[];
  /** The ground is full: the plant chosen leaves for the new one. */
  swap?: boolean;
};

/**
 * The places of the ground, as they are seen: the bed's four in a row, the
 * garden's nine in three rows, the back one on top.
 */
function PlacePicker({
  ground,
  plant,
  place,
  onPick,
}: {
  ground: Ground;
  plant: GardenPlant;
  place: number | undefined;
  onPick: (slot: number) => void;
}) {
  const rows =
    ground.level === "jardim"
      ? [
          [0, 1, 2],
          [3, 4, 5],
          [6, 7, 8],
        ]
      : [bedPlaces];
  const rowNames =
    ground.level === "jardim" ? ["Fundo", "Meio", "Frente"] : ["Canteiro"];
  return (
    <div
      className="garden-places"
      data-level={ground.level}
      role="radiogroup"
      aria-label={ground.swap ? "Planta que vai sair" : "Lugar para plantar"}
    >
      {rows.map((row, r) => (
        <div className="garden-places-row" key={r}>
          {row.map((slot, i) => {
            const taken = ground.beds.find((bed) => bed.slot === slot);
            const open = ground.open.includes(slot);
            const label = `${rowNames[r]}, lugar ${i + 1}`;
            return (
              <button
                key={slot}
                type="button"
                role="radio"
                aria-checked={place === slot}
                aria-label={
                  taken ? `${label}: ${plants[taken.plant].name}` : label
                }
                disabled={!open}
                className="garden-place"
                onClick={() => onPick(slot)}
              >
                <svg viewBox="40 40 120 120" aria-hidden="true">
                  {taken && !(ground.swap && place === slot) ? (
                    <Plant
                      plant={taken.plant}
                      stage={5}
                      x={100}
                      y={150}
                      scale={0.95}
                    />
                  ) : place === slot ? (
                    <Plant
                      plant={plant}
                      stage={3}
                      x={100}
                      y={150}
                      scale={0.95}
                    />
                  ) : (
                    <ellipse cx="100" cy="146" rx="26" ry="8" />
                  )}
                </svg>
                <span>
                  {ground.swap && taken && place === slot
                    ? plants[plant].name
                    : taken
                      ? plants[taken.plant].name
                      : place === slot
                        ? "Aqui"
                        : "Livre"}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * Chooses a plant, then a pot. A new plant for the ground chooses its place
 * instead of a pot.
 */
export function PlantPicker({
  title,
  intro,
  potChoices,
  skipPot = false,
  ground,
  onClose,
  onDone,
}: {
  title: string;
  intro: string;
  potChoices: GardenPot[];
  skipPot?: boolean;
  /** With it, the person chooses where the plant goes. */
  ground?: Ground;
  onClose: () => void;
  onDone: (
    plant: GardenPlant,
    pot: GardenPot,
    slot?: number,
  ) => Promise<unknown>;
}) {
  const [plant, setPlant] = useState<GardenPlant>();
  const [pot, setPot] = useState<GardenPot>("terracota");
  const [place, setPlace] = useState(ground?.open[0]);
  const [step, setStep] = useState<"plant" | "pot" | "place">("plant");
  const action = useAction();
  const finish = (chosen: GardenPlant, chosenPot: GardenPot, slot?: number) =>
    void action.run(() => onDone(chosen, chosenPot, slot));
  // A swap always asks which plant leaves, even with one place.
  const choosePlace = Boolean(
    ground && (ground.open.length > 1 || ground.swap),
  );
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
              onClick={() =>
                !skipPot
                  ? setStep("pot")
                  : choosePlace
                    ? setStep("place")
                    : finish(plant!, pot, place)
              }
            >
              {!skipPot
                ? "Escolher o vaso"
                : choosePlace
                  ? "Escolher o lugar"
                  : "Plantar"}
            </button>
          </>
        ) : step === "place" && ground ? (
          <>
            <p>
              {ground.swap
                ? `O canteiro está cheio. Qual planta vai dar lugar à sua ${plants[plant!].name.toLowerCase()}? Ela sai do jardim.`
                : `Onde plantar a sua ${plants[plant!].name.toLowerCase()}? Toque num lugar livre.`}
            </p>
            <PlacePicker
              ground={ground}
              plant={plant!}
              place={place}
              onPick={setPlace}
            />
            <div className="inline-actions">
              <button
                type="button"
                disabled={place === undefined || action.pending}
                onClick={() => finish(plant!, pot, place)}
              >
                <Sprout size={17} />{" "}
                {ground.swap ? "Trocar por esta" : "Plantar aqui"}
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
        ground={groundOf(state)}
        onClose={() => setChoosing(false)}
        onDone={(plant, _pot, slot) =>
          store.mutate((data) => {
            plantSeed(data, plant, undefined, slot);
            if (!data.garden.seen.includes(unlock.id))
              data.garden.seen = [...data.garden.seen, unlock.id].slice(-80);
          })
        }
      />
    );
  const choose = unlock.newPlant && state.plantsToChoose > 0;
  return (
    <PartyDialog key={unlock.id} onCancel={() => void seen()}>
      <Celebrate sound="stage" />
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
          decor={state.decor}
          sign={gardenSign(store.data)}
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
  quiet = false,
}: ScreenProps & {
  today: string;
  onPlanted?: () => void;
  /** Beside a more important action, the button is lighter. */
  quiet?: boolean;
}) {
  const garden = store.data.garden;
  const state = gardenState(store.data, today);
  const action = useAction();
  const [picking, setPicking] = useState(false);
  const [rain, setRain] = useState(false);
  if (!garden.plant)
    return (
      <section className="garden-card garden-card-empty">
        <svg viewBox="56 66 88 88" aria-hidden="true">
          <Pot pot="terracota" x={100} y={110} />
          <Plant plant="girassol" stage={0} x={100} y={110} />
        </svg>
        <div>
          <p className="eyebrow">MEU JARDIM DOS SONHOS</p>
          <h2>Comece a cultivar seu jardim</h2>
          <p>Escolha uma planta. Ela cresce com cada passo que você dá.</p>
          <div className="inline-actions">
            <button
              type="button"
              className={quiet ? "secondary" : undefined}
              onClick={() => setPicking(true)}
            >
              <Sprout size={17} /> Escolher minha planta
            </button>
            {gardenPreviewEnabled && (
              <a href="#/jardim/previa">Ver como o jardim cresce →</a>
            )}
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
          decor={state.decor}
          sign={gardenSign(store.data)}
          label={`Meu jardim: ${stageNames[state.stage]}, ${healthText[state.health].toLowerCase()}`}
        />
        <GardenShine points={state.points} rain={rain} />
      </a>
      <div>
        <p className="eyebrow">MEU JARDIM DOS SONHOS</p>
        <h2>{healthText[state.health]}</h2>
        {!state.caredToday && (
          <p>{healthMessage(state.health, state.away, false)}</p>
        )}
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
                void action.run(() => {
                  setRain(true);
                  return waterGarden(store, today);
                }, "Seu jardim foi regado. Até amanhã!")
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
  const [rain, setRain] = useState(false);
  const hero = useRef<HTMLElement>(null);
  const share = useAction();
  const nextUnlock = unlocks.find((unlock) => !state.reachedIds.has(unlock.id));
  const unlockItem = (unlock: (typeof unlocks)[number]) => {
    const done = state.reachedIds.has(unlock.id);
    const [value, total] = unlock.progress(state.counts);
    return (
      <li key={unlock.id} data-reached={done || undefined}>
        <span className="garden-unlock-icon" aria-hidden="true">
          {done ? "✿" : <Lock size={20} />}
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
  };
  return (
    <div className="garden-page">
      <div className="page-title">
        <div className="page-band">
          <h1 tabIndex={-1}>Meu jardim</h1>
        </div>
        <p className="page-subtitle">
          Aqui você vê o seu cuidado virar planta.
        </p>
      </div>
      {!garden.plant ? (
        <GardenCard store={store} today={today} />
      ) : (
        <>
          <section
            className="garden-hero surface"
            data-health={state.health}
            ref={hero}
          >
            <div className="garden-view">
              {" "}
              <GardenScene
                plant={garden.plant}
                pot={garden.pot ?? "terracota"}
                stage={state.stage}
                beds={state.beds}
                level={state.level}
                health={state.health}
                butterflies={state.butterflies}
                decor={state.decor}
                sign={gardenSign(store.data)}
                depth
                label={`Meu jardim: ${stageNames[state.stage]}, ${healthText[state.health].toLowerCase()}`}
              />
              <GardenShine points={state.points} rain={rain} />
            </div>
            <div className="garden-status">
              <h2>{healthText[state.health]}</h2>
              <p className="garden-level">
                {state.level === "vaso"
                  ? "Um vaso"
                  : state.level === "canteiro"
                    ? "Um canteiro"
                    : "Um jardim"}
                , {stageNames[state.stage].toLowerCase()}
              </p>
              {!state.caredToday && (
                <p>{healthMessage(state.health, state.away, false)}</p>
              )}
              <p className="small muted">
                {streak === 1
                  ? "1 dia seguido de cuidado."
                  : `${streak} dias seguidos de cuidado.`}
              </p>
              {state.caredToday ? (
                <span className="garden-done">
                  <Droplets size={20} /> Regado hoje
                </span>
              ) : (
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() =>
                    void action.run(() => {
                      setRain(true);
                      return waterGarden(store, today);
                    }, "Seu jardim foi regado. Até amanhã!")
                  }
                >
                  <Droplets size={20} /> Regar meu jardim
                </button>
              )}
              <Feedback action={action} />
              <button
                type="button"
                className="text-button garden-share"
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
                <Share2 size={20} /> Compartilhar meu jardim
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
                  <button type="button" onClick={() => setPicking("more")}>
                    <Sprout size={20} /> Plantar uma semente
                  </button>
                </>
              ) : state.swapPlaces.length > 0 ? (
                <>
                  <p>
                    O canteiro está cheio. Use uma semente para trocar uma
                    planta por outra.
                  </p>
                  <button type="button" onClick={() => setPicking("more")}>
                    <Sprout size={20} /> Trocar uma planta
                  </button>
                </>
              ) : (
                <p>
                  Com 2 etapas conquistadas, o vaso vira canteiro e você planta.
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
          <details className="surface fold">
            <summary>
              <h2>Como o jardim funciona</h2>
            </summary>
            <ul className="garden-how">
              <li>
                <strong>Para crescer:</strong> cada passo feito, cada dia
                regado, cada dia no diário, e cada etapa conquistada fazem as
                suas plantas crescerem.
              </li>
              <li>
                <strong>Para não murchar:</strong> cuide um pouco por dia. Se
                ficar uns dias sem cuidar, a planta murcha, mas volta quando
                você cuida.
              </li>
              <li>
                <strong>Mais espaço:</strong> com 2 etapas conquistadas, o vaso
                vira canteiro. Com o primeiro sonho realizado, vira um jardim
                com 9 lugares.
              </li>
              <li>
                <strong>Sementes:</strong> você ganha com etapas, sonhos e a
                cada 7 dias de cuidado. Com o canteiro cheio, uma semente serve
                para trocar uma planta por outra.
              </li>
              <li>
                <strong>Enfeites e vasos:</strong> chegam com as conquistas.
                Você escolhe quais mostrar.
              </li>
            </ul>
            {gardenPreviewEnabled && (
              <a href="#/jardim/previa">Ver como o jardim cresce</a>
            )}
          </details>
          <details className="surface fold">
            <summary>
              <h2>Trocar o vaso</h2>
              <span className="small muted">
                {pots[garden.pot ?? "terracota"].name}
              </span>
            </summary>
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
          </details>
          <details className="surface fold">
            <summary>
              <h2>Enfeites</h2>
              <span className="small muted">
                {state.decorEarned.length} de {Object.keys(decor).length}
              </span>
            </summary>
            <div className="garden-pots garden-decor-choices">
              {(Object.keys(decor) as GardenDecor[]).map((key) => {
                const earned = state.decorEarned.includes(key);
                const shown = state.decor.includes(key);
                const unlock = unlocks.find(
                  (item) => item.id === decor[key].unlock,
                );
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={shown}
                    disabled={!earned}
                    className="garden-choice garden-decor-choice"
                    onClick={() =>
                      void store.mutate((data) => {
                        const hidden = data.garden.hidden_decor;
                        data.garden.hidden_decor = hidden.includes(key)
                          ? hidden.filter((item) => item !== key)
                          : [...hidden, key];
                      })
                    }
                  >
                    <img
                      src={`${import.meta.env.BASE_URL}jardim/enfeites/${key}.webp`}
                      alt=""
                      loading="lazy"
                    />
                    <strong>{decor[key].name}</strong>
                    <span>
                      {!earned
                        ? `Vem com: ${unlock?.title}`
                        : shown
                          ? "No jardim"
                          : "Guardado"}
                    </span>
                  </button>
                );
              })}
            </div>
            {state.decorEarned.includes("plaquinha") && (
              <SignPicker store={store} />
            )}
          </details>
          <section className="surface">
            <h2>Conquistas</h2>
            {nextUnlock && (
              <ol className="garden-unlocks">{unlockItem(nextUnlock)}</ol>
            )}
            <details className="fold-link">
              <summary>
                Ver todas ({state.reachedIds.size} de {unlocks.length})
              </summary>
              <ol className="garden-unlocks">
                {unlocks
                  .filter((unlock) => unlock !== nextUnlock)
                  .map(unlockItem)}
              </ol>
            </details>
          </section>
        </>
      )}
      {picking === "more" && (
        <PlantPicker
          title={
            state.plantsToChoose
              ? "Escolha uma planta nova"
              : "Trocar uma planta"
          }
          intro={
            state.plantsToChoose
              ? "Ela vai crescer no seu canteiro, ao lado da primeira."
              : "Escolha a planta nova. Depois, escolha qual planta ela substitui."
          }
          potChoices={state.pots}
          skipPot
          ground={groundOf(state)}
          onClose={() => setPicking(null)}
          onDone={(plant, _pot, slot) =>
            store
              .mutate((data) => {
                plantSeed(data, plant, undefined, slot);
              })
              .then(() => setPicking(null))
          }
        />
      )}
    </div>
  );
}
