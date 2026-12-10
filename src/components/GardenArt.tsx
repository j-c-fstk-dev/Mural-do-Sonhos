import { useId, useState } from "react";
import type { GardenPlant, GardenPot, Health } from "../data/garden";

/**
 * The garden's pictures were made in Blender. Plants and pots share one
 * camera: a 1024 × 1280 picture whose soil point is (512, 920). One pixel of
 * those pictures is PX units of the drawings here.
 */
const PX = 0.12;
const art = (path: string) => `${import.meta.env.BASE_URL}jardim/${path}.webp`;

/** A garden picture placed so its soil point lands on (x, y). */
function SoilImage({
  href,
  x,
  y,
  scale = 1,
  onError,
}: {
  href: string;
  x: number;
  y: number;
  scale?: number;
  onError: () => void;
}) {
  const k = PX * scale;
  return (
    <image
      href={href}
      x={x - 512 * k}
      y={y - 920 * k}
      width={1024 * k}
      height={1280 * k}
      onError={onError}
    />
  );
}

/** One plant, growing from its base at (x, y). Stage 0 is the seed. */
export function Plant(props: {
  plant: GardenPlant;
  stage: number;
  x?: number;
  y?: number;
  scale?: number;
}) {
  const [failed, setFailed] = useState(false);
  const { plant, stage, x = 100, y = 150, scale = 1 } = props;
  if (failed) return <DrawnPlant {...props} />;
  return (
    <g className={stage <= 0 ? "plant-seed" : "plant-body"}>
      <SoilImage
        href={art(`plantas/${plant}-${Math.max(0, Math.min(stage, 5))}`)}
        x={x}
        y={y}
        scale={scale}
        onError={() => setFailed(true)}
      />
    </g>
  );
}

/** A pot whose soil is at (x, y). */
export function Pot(props: { pot: GardenPot; x?: number; y?: number }) {
  const [failed, setFailed] = useState(false);
  const { pot, x = 100, y = 150 } = props;
  if (failed) return <DrawnPot {...props} />;
  return (
    <g className="garden-pot">
      <ellipse
        cx={x}
        cy={y + 326 * PX}
        rx={250 * PX}
        ry={14 * PX}
        fill="#3b2f2a"
        opacity={0.16}
      />
      <SoilImage
        href={art(`vasos/${pot}`)}
        x={x}
        y={y}
        onError={() => setFailed(true)}
      />
    </g>
  );
}

const potColors: Record<GardenPot, { body: string; rim: string }> = {
  terracota: { body: "#c9744f", rim: "#b0603d" },
  azul: { body: "#7c9bd1", rim: "#6383bb" },
  branco: { body: "#f5f0e8", rim: "#e2d9cc" },
  listrado: { body: "#f3e6d3", rim: "#d98a8a" },
  dourado: { body: "#e0b84e", rim: "#c59a2e" },
};

const leafColor: Record<GardenPlant, string> = {
  girassol: "#5f9e4f",
  lavanda: "#8fa98a",
  margarida: "#6aa05a",
  cacto: "#5c9a6b",
};

function Leaf({
  x,
  y,
  size,
  side,
  color,
  thin = false,
}: {
  x: number;
  y: number;
  size: number;
  side: 1 | -1;
  color: string;
  thin?: boolean;
}) {
  const w = thin ? size * 0.32 : size * 0.55;
  return (
    <path
      className="plant-leaf"
      d={`M${x} ${y} q${side * size * 0.5} ${-w} ${side * size} 0 q${-side * size * 0.5} ${w} ${-side * size} 0z`}
      fill={color}
    />
  );
}

function Flower({
  plant,
  x,
  y,
  open,
}: {
  plant: GardenPlant;
  x: number;
  y: number;
  open: boolean;
}) {
  if (!open)
    return (
      <ellipse
        className="plant-bud"
        cx={x}
        cy={y}
        rx={6}
        ry={9}
        fill={
          plant === "girassol"
            ? "#d9b13b"
            : plant === "lavanda"
              ? "#9b7fc4"
              : plant === "cacto"
                ? "#e48aa8"
                : "#f3efe6"
        }
        stroke="#6aa05a"
        strokeWidth={2}
      />
    );
  if (plant === "lavanda")
    return (
      <g className="plant-flower">
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse
            key={i}
            cx={x + (i % 2 ? 3 : -3)}
            cy={y - i * 5}
            rx={4}
            ry={3.2}
            fill={i % 2 ? "#9b7fc4" : "#8a6bb8"}
          />
        ))}
      </g>
    );
  const petals = plant === "girassol" ? 14 : plant === "cacto" ? 6 : 12;
  const length = plant === "girassol" ? 17 : plant === "cacto" ? 8 : 12;
  const color =
    plant === "girassol"
      ? "#f2c230"
      : plant === "cacto"
        ? "#ee8fb0"
        : "#fffdf7";
  const center =
    plant === "girassol"
      ? "#7a4b2a"
      : plant === "cacto"
        ? "#f6d36b"
        : "#f2c230";
  return (
    <g className="plant-flower">
      {Array.from({ length: petals }, (_, i) => (
        <ellipse
          key={i}
          cx={x}
          cy={y - length / 2 - 3}
          rx={plant === "girassol" ? 4.5 : 3.6}
          ry={length / 2}
          fill={color}
          stroke={plant === "margarida" ? "#e6dccb" : "none"}
          strokeWidth={0.8}
          transform={`rotate(${(360 / petals) * i} ${x} ${y})`}
        />
      ))}
      <circle
        cx={x}
        cy={y}
        r={plant === "girassol" ? 9 : plant === "cacto" ? 3.5 : 5.5}
        fill={center}
      />
    </g>
  );
}

/** The drawing used when the plant's picture can't load. */
function DrawnPlant({
  plant,
  stage,
  x = 100,
  y = 150,
  scale = 1,
}: {
  plant: GardenPlant;
  stage: number;
  x?: number;
  y?: number;
  scale?: number;
}) {
  const leaf = leafColor[plant];
  if (stage <= 0)
    return (
      <g className="plant-seed">
        <ellipse cx={x} cy={y - 3} rx={5} ry={3.5} fill="#8a5a3c" />
        <path
          d={`M${x - 1} ${y - 6} q2 -3 4 -2`}
          stroke="#6aa05a"
          strokeWidth={1.5}
          fill="none"
        />
      </g>
    );
  const transform = `translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`;
  if (plant === "cacto") {
    const height = [0, 16, 30, 48, 58, 62][Math.min(stage, 5)];
    const top = y - height;
    return (
      <g transform={transform}>
        <g className="plant-body">
          <rect
            x={x - 11}
            y={top}
            width={22}
            height={height}
            rx={11}
            fill={leaf}
          />
          {stage >= 3 && (
            <>
              <path
                d={`M${x - 10} ${y - height * 0.45} h-9 v-16`}
                stroke={leaf}
                strokeWidth={9}
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={`M${x + 10} ${y - height * 0.6} h8 v-12`}
                stroke={leaf}
                strokeWidth={9}
                strokeLinecap="round"
                fill="none"
              />
            </>
          )}
          {[0.25, 0.5, 0.75].map((share) => (
            <line
              key={share}
              x1={x - 3}
              x2={x + 3}
              y1={top + height * share}
              y2={top + height * share - 2}
              stroke="#e9f1dc"
              strokeWidth={1}
            />
          ))}
          {stage >= 4 && (
            <Flower plant={plant} x={x} y={top + 2} open={stage >= 5} />
          )}
        </g>
      </g>
    );
  }
  const height = [0, 22, 46, 70, 84, 92][Math.min(stage, 5)];
  const top = y - height;
  const thin = plant === "lavanda";
  const pairs = Math.min(stage + 1, 5);
  const stems = plant === "lavanda" && stage >= 3 ? [-12, 0, 12] : [0];
  return (
    <g transform={transform}>
      <g className="plant-body">
        {stems.map((offset) => (
          <path
            key={offset}
            d={`M${x} ${y} Q${x + offset * 0.3} ${y - height / 2} ${x + offset} ${top + Math.abs(offset)}`}
            stroke="#5b8f48"
            strokeWidth={plant === "girassol" ? 4 : 3}
            fill="none"
            strokeLinecap="round"
          />
        ))}
        {Array.from({ length: pairs }, (_, i) => {
          const ly = y - 8 - (i * (height - 14)) / Math.max(1, pairs);
          const size =
            (plant === "girassol" ? 24 : 18) *
            (1 - i * 0.08) *
            (stage === 1 ? 0.6 : 1);
          return (
            <g key={i}>
              <Leaf
                x={x}
                y={ly}
                size={size}
                side={-1}
                color={leaf}
                thin={thin}
              />
              <Leaf
                x={x}
                y={ly - 5}
                size={size}
                side={1}
                color={leaf}
                thin={thin}
              />
            </g>
          );
        })}
        {stage >= 4 &&
          stems.map((offset) => (
            <Flower
              key={offset}
              plant={plant}
              x={x + offset}
              y={top + Math.abs(offset)}
              open={stage >= 5}
            />
          ))}
      </g>
    </g>
  );
}

function DrawnPot({
  pot,
  x = 100,
  y = 150,
}: {
  pot: GardenPot;
  x?: number;
  y?: number;
}) {
  const color = potColors[pot];
  return (
    <g className="garden-pot">
      <path
        d={`M${x - 38} ${y + 6} L${x + 38} ${y + 6} L${x + 29} ${y + 58} L${x - 29} ${y + 58} Z`}
        fill={color.body}
        stroke={pot === "branco" ? "#d6ccbd" : "none"}
      />
      {pot === "listrado" &&
        [18, 30, 42].map((dy) => (
          <path
            key={dy}
            d={`M${x - 38 + dy * 0.17} ${y + dy} L${x + 38 - dy * 0.17} ${y + dy}`}
            stroke="#d98a8a"
            strokeWidth={5}
          />
        ))}
      {pot === "dourado" && (
        <path
          d={`M${x - 24} ${y + 14} L${x - 19} ${y + 50}`}
          stroke="#fff3c4"
          strokeWidth={4}
          strokeLinecap="round"
          opacity={0.8}
        />
      )}
      <rect
        x={x - 43}
        y={y - 4}
        width={86}
        height={14}
        rx={4}
        fill={color.rim}
      />
      <ellipse cx={x} cy={y - 2} rx={36} ry={4} fill="#6b4a35" />
    </g>
  );
}

// The bed picture (2048 × 768) is BED units per pixel here, with the soil
// line at y = 200 and four places to plant along it.
const BED = 0.0853;
const bedX = 146 - 39 * BED;
const bedY = 174 - 200 * BED;
const bedSpots = [424, 824, 1224, 1624].map((px) => bedX + px * BED);

// In a pot, the scene comes closer while the plant is small, so the first
// days don't look empty, and moves back as it grows. The pot's bottom stays
// in place.
const potZoom = [2.2, 2.2, 2.0, 1.7, 1.45, 1.3];

const butterflies = [
  { x: 215, y: 70, name: "lilas" },
  { x: 250, y: 104, name: "laranja" },
];

/**
 * A butterfly beating its wings: a strip of 6 frames (wings open, rising,
 * almost closed, and back), shown one at a time. Without the strip, the
 * single picture is squeezed instead.
 */
function Butterfly({ name }: { name: string }) {
  const [strip, setStrip] = useState(true);
  if (!strip)
    return (
      <g className="butterfly-wings">
        <image
          href={art(`extras/borboleta-${name}`)}
          x="-16"
          y="-16"
          width="32"
          height="32"
        />
      </g>
    );
  return (
    <svg x="-16" y="-16" width="32" height="32" viewBox="0 0 128 128">
      <image
        className="butterfly-frames"
        href={art(`extras/borboleta-${name}-asas`)}
        width="768"
        height="128"
        onError={() => setStrip(false)}
      />
    </svg>
  );
}

/** The whole garden: a pot, a bed or a garden, as conquests come. */
export function GardenScene({
  plant,
  pot,
  stage,
  beds,
  level,
  health,
  butterflies: withButterflies = false,
  label,
}: {
  plant: GardenPlant;
  pot: GardenPot;
  stage: number;
  beds: { plant: GardenPlant; pot: GardenPot }[];
  level: "vaso" | "canteiro" | "jardim";
  health: Health;
  butterflies?: boolean;
  label: string;
}) {
  const clip = `garden-clip-${useId().replace(/:/g, "")}`;
  const other = Math.max(1, stage - 1);
  return (
    <svg
      className="garden-scene"
      viewBox="0 0 320 230"
      role="img"
      aria-label={label}
      data-health={health}
      data-level={level}
    >
      <defs>
        <clipPath id={clip}>
          <rect width="320" height="230" rx="18" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect
          width="320"
          height="230"
          fill={level === "jardim" ? "#b9cfdc" : "#d9d0dc"}
        />
        <image
          href={art(`cenario/fundo-${level}`)}
          width="320"
          height="230"
          preserveAspectRatio="xMidYMid slice"
        />
        <image
          className="garden-sun"
          href={art("extras/sol")}
          x="250"
          y="18"
          width="46"
          height="46"
          opacity={health === "seca" ? 0.35 : 1}
        />
        {level !== "vaso" && (
          <ellipse
            cx={bedX + 1024 * BED}
            cy={bedY + 714 * BED}
            rx={1000 * BED}
            ry={4}
            fill="#3b2f2a"
            opacity={0.16}
          />
        )}
        {level !== "vaso" && (
          <image
            className="garden-bed"
            href={art("cenario/canteiro")}
            x={bedX}
            y={bedY}
            width={2048 * BED}
            height={768 * BED}
          />
        )}
        <g className="garden-plants">
          {level === "vaso" ? (
            <g
              className="garden-zoom"
              style={{
                transform: `translate(160px, 205px) scale(${potZoom[Math.max(0, Math.min(stage, 5))]}) translate(-160px, -200px)`,
              }}
            >
              <Pot pot={pot} x={160} y={160} />
              <Plant plant={plant} stage={stage} x={160} y={160} />
            </g>
          ) : (
            <>
              <g>
                <Pot pot={pot} x={80} y={150} />
                <Plant plant={plant} stage={stage} x={80} y={150} />
              </g>
              {beds.slice(0, 4).map((bed, i) => (
                <Plant
                  key={i}
                  plant={bed.plant}
                  stage={other}
                  x={bedSpots[i]}
                  y={174}
                  scale={0.62}
                />
              ))}
            </>
          )}
        </g>
        {withButterflies && health !== "seca" && (
          <g className="garden-butterflies" aria-hidden="true">
            {butterflies.map((item) => (
              <g
                key={item.name}
                className="butterfly"
                transform={`translate(${item.x} ${item.y})`}
              >
                <Butterfly name={item.name} />
              </g>
            ))}
          </g>
        )}
      </g>
    </svg>
  );
}
