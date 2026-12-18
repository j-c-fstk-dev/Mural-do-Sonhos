import { useState } from "react";
import { GardenScene } from "../components/GardenArt";
import { PageTitle } from "../components/ui";
import {
  decor,
  healthText,
  plants,
  pots,
  stageNames,
  type GardenDecor,
  type GardenPlant,
  type GardenPot,
  type Health,
} from "../data/garden";

const levels = {
  vaso: "Vaso (começo)",
  canteiro: "Canteiro (meta grande)",
  jardim: "Jardim (sonho realizado)",
} as const;
type Level = keyof typeof levels;

/**
 * Every look of the garden, to see what is coming. It only shows: nothing
 * here changes the person's own garden.
 */
export function GardenPreview() {
  const [plant, setPlant] = useState<GardenPlant>("girassol");
  const [pot, setPot] = useState<GardenPot>("terracota");
  const [stage, setStage] = useState(5);
  const [level, setLevel] = useState<Level>("jardim");
  const [health, setHealth] = useState<Health>("viva");
  const [butterflies, setButterflies] = useState(true);
  const [withDecor, setWithDecor] = useState(true);
  const others = (Object.keys(plants) as GardenPlant[]).filter(
    (item) => item !== plant,
  );
  return (
    <>
      <PageTitle eyebrow="MEU JARDIM DOS SONHOS" title="Como o jardim cresce">
        Veja todas as fases, vasos e níveis do jardim. Isto é só uma prévia: o
        seu jardim não muda.
      </PageTitle>
      <section className="surface garden-preview">
        <GardenScene
          plant={plant}
          pot={pot}
          stage={stage}
          beds={
            level === "vaso"
              ? []
              : [...others, ...others]
                  .slice(0, 9)
                  .map((item) => ({ plant: item, pot, stage }))
          }
          level={level}
          health={health}
          butterflies={butterflies}
          decor={withDecor ? (Object.keys(decor) as GardenDecor[]) : []}
          sign="Gratidão"
          depth
          label={`Prévia: ${plants[plant].name}, ${stageNames[stage]}, ${levels[level]}`}
        />
        <div className="garden-preview-controls">
          <label>
            Planta
            <select
              value={plant}
              onChange={(event) => setPlant(event.target.value as GardenPlant)}
            >
              {(Object.keys(plants) as GardenPlant[]).map((key) => (
                <option key={key} value={key}>
                  {plants[key].name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fase: {stageNames[stage]}
            <input
              type="range"
              min={0}
              max={5}
              value={stage}
              onChange={(event) => setStage(Number(event.target.value))}
            />
          </label>
          <label>
            Vaso
            <select
              value={pot}
              onChange={(event) => setPot(event.target.value as GardenPot)}
            >
              {(Object.keys(pots) as GardenPot[]).map((key) => (
                <option key={key} value={key}>
                  {pots[key].name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nível
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value as Level)}
            >
              {(Object.keys(levels) as Level[]).map((key) => (
                <option key={key} value={key}>
                  {levels[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Saúde
            <select
              value={health}
              onChange={(event) => setHealth(event.target.value as Health)}
            >
              {(Object.keys(healthText) as Health[]).map((key) => (
                <option key={key} value={key}>
                  {healthText[key]}
                </option>
              ))}
            </select>
          </label>
          <label className="garden-preview-check">
            <input
              type="checkbox"
              checked={butterflies}
              onChange={(event) => setButterflies(event.target.checked)}
            />
            Borboletas (30 dias de cuidado)
          </label>
          <label className="garden-preview-check">
            <input
              type="checkbox"
              checked={withDecor}
              onChange={(event) => setWithDecor(event.target.checked)}
            />
            Enfeites e abelha
          </label>
        </div>
        <a href="#/jardim">← Voltar para o meu jardim</a>
      </section>
    </>
  );
}
