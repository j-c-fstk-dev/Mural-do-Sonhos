import { Plant, Pot } from "../components/GardenArt";
import type { ScreenProps } from "../components/ui";
import type { GardenPlant, GardenPot } from "../data/garden";

const order: GardenPlant[] = [
  "girassol",
  "tulipa",
  "lavanda",
  "margarida",
  "rosa",
  "cacto",
  "morango",
];
const potOrder: GardenPot[] = [
  "terracota",
  "azul",
  "listrado",
  "branco",
  "dourado",
];

/**
 * The plant at the end of a stage. The first stage has the plant and the pot
 * the person chose for the garden; the next ones follow in order.
 */
export function StagePlant({
  store,
  number,
  stage,
}: ScreenProps & { number: number; stage: number }) {
  const { plant, pot } = store.data.garden;
  const from = Math.max(0, order.indexOf(plant ?? order[0]));
  const potFrom = Math.max(0, potOrder.indexOf(pot ?? potOrder[0]));
  return (
    <svg className="stage-plant" viewBox="45 16 110 156" aria-hidden="true">
      <Pot
        pot={potOrder[(potFrom + number - 1) % potOrder.length]}
        x={100}
        y={128}
      />
      <Plant
        plant={order[(from + number - 1) % order.length]}
        stage={stage}
        x={100}
        y={128}
      />
    </svg>
  );
}
