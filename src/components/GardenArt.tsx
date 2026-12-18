import {
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  bedPlaces,
  placeBeds,
  type GardenDecor,
  type GardenPlant,
  type GardenPot,
  type Health,
} from "../data/garden";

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

/**
 * Each plant sways at its own pace, so the garden doesn't move as one block.
 * The pace comes from the place, so it stays the same between renders.
 */
function sway(x: number, y: number): CSSProperties {
  const n = Math.abs(Math.round(x * 7 + y * 13));
  return {
    "--sway-time": `${6 + (n % 5) * 0.6}s`,
    "--sway-delay": `${-((n % 17) * 0.4)}s`,
  } as CSSProperties;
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
    <g
      className={stage <= 0 ? "plant-seed" : "plant-body plant-art"}
      style={sway(x, y)}
    >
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
  rosa: "#4f7f45",
  tulipa: "#5f9a8a",
  morango: "#5c9a4f",
};

/** Petal colors of the drawings used when a picture can't load. */
const petalColor: Partial<Record<GardenPlant, string>> = {
  girassol: "#f2c230",
  cacto: "#ee8fb0",
  rosa: "#d5485a",
  tulipa: "#f08bb0",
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
              : (petalColor[plant] ?? "#f3efe6")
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
  const color = petalColor[plant] ?? "#fffdf7";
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
        <g className="plant-body" style={sway(x, y)}>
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
      <g className="plant-body" style={sway(x, y)}>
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
 * A butterfly's own trip around the garden: a loop through a few places
 * picked at random, on a smooth curve, at its own speed. Each butterfly gets
 * a different loop each time the garden opens. Still for whoever asked the
 * phone for less motion.
 */
function Flight({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: ReactNode;
}) {
  const [trip] = useState(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      return null;
    const points: [number, number][] = [[0, 0]];
    for (let i = 0; i < 6; i++)
      points.push([20 + Math.random() * 280 - x, 28 + Math.random() * 140 - y]);
    return { path: loop(points), time: 24 + Math.random() * 12 };
  });
  return (
    <g transform={`translate(${x} ${y})`}>
      <g>
        {trip && (
          <animateMotion
            dur={`${trip.time.toFixed(1)}s`}
            repeatCount="indefinite"
            path={trip.path}
          />
        )}
        {children}
      </g>
    </g>
  );
}

/** A closed, smooth curve through the points (Catmull-Rom as Béziers). */
function loop(points: [number, number][]) {
  const n = points.length;
  const at = (i: number) => points[(i + n) % n];
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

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

// The garden's bed in the ground (2048 × 1024) is HORTA units per pixel,
// with nine places to plant, from the back row to the front one. Each row is
// smaller with the distance.
const HORTA = 0.1295;
const hortaX = 70;
const hortaY = 94;
const hortaSpots = [
  [690, 540, 0.72],
  [1024, 540, 0.72],
  [1358, 540, 0.72],
  [610, 690, 0.86],
  [1024, 690, 0.86],
  [1438, 690, 0.86],
  [520, 860, 1],
  [1024, 860, 1],
  [1528, 860, 1],
].map(([x, y, scale]) => ({
  x: hortaX + x * HORTA,
  y: hortaY + y * HORTA,
  scale: ((0.66 * HORTA) / PX) * scale,
}));

type Spot = { x: number; y: number; scale: number };

/**
 * Where each decoration stands, on each level. In the pot the scene is the
 * pot's own, which comes closer while the plant is small.
 */
const decorSpots: Record<
  "vaso" | "canteiro" | "jardim",
  Record<GardenDecor, Spot>
> = {
  vaso: {
    regador: { x: 121, y: 198, scale: 0.8 },
    sapinho: { x: 199, y: 199, scale: 0.8 },
    gnomo: { x: 97, y: 197, scale: 0.8 },
    cogumelos: { x: 222, y: 199, scale: 0.8 },
    plaquinha: { x: 245, y: 196, scale: 0.8 },
    banquinho: { x: 66, y: 195, scale: 0.8 },
    "casinha-abelhas": { x: 272, y: 195, scale: 0.8 },
  },
  canteiro: {
    regador: { x: 112, y: 214, scale: 0.55 },
    sapinho: { x: 84, y: 224, scale: 0.55 },
    gnomo: { x: 17, y: 200, scale: 0.6 },
    cogumelos: { x: 136, y: 226, scale: 0.5 },
    plaquinha: { x: 300, y: 222, scale: 0.6 },
    banquinho: { x: 38, y: 224, scale: 0.5 },
    "casinha-abelhas": { x: 128, y: 196, scale: 0.55 },
  },
  jardim: {
    regador: { x: 72, y: 227, scale: 0.5 },
    sapinho: { x: 30, y: 226, scale: 0.5 },
    gnomo: { x: 87, y: 196, scale: 0.5 },
    cogumelos: { x: 255, y: 143, scale: 0.4 },
    plaquinha: { x: 108, y: 143, scale: 0.42 },
    banquinho: { x: 150, y: 140, scale: 0.36 },
    "casinha-abelhas": { x: 288, y: 141, scale: 0.42 },
  },
};

/** Where a bee can land on each plant in flower, in its picture's pixels. */
const flowerSpot: Record<GardenPlant, [number, number]> = {
  girassol: [490, 140],
  lavanda: [517, 150],
  margarida: [534, 130],
  cacto: [515, 150],
  rosa: [425, 130],
  tulipa: [512, 140],
  morango: [544, 470],
};
/** The little door of the bee house, in its picture's pixels. */
const beeDoor = [475, 567];

/** A decoration standing on the ground at the spot. */
function Decor({
  item,
  spot,
  sign,
}: {
  item: GardenDecor;
  spot: Spot;
  sign?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const k = PX * spot.scale;
  return (
    <g className={`garden-decor garden-decor-${item}`}>
      <SoilImage
        href={art(`enfeites/${item}`)}
        x={spot.x}
        y={spot.y}
        scale={spot.scale}
        onError={() => setFailed(true)}
      />
      {item === "plaquinha" && sign && (
        <text
          className="garden-sign"
          x={spot.x}
          y={spot.y + (653 - 920) * k}
          fontSize={30 * k}
          textAnchor="middle"
          dominantBaseline="middle"
        >
          {sign}
        </text>
      )}
    </g>
  );
}

/**
 * A bee that leaves its house, flies to a flower, stays a little and goes
 * back home. With less motion, it just rests on the flower.
 */
function Bee({
  home,
  flower,
  size,
}: {
  home: [number, number];
  flower: [number, number];
  size: number;
}) {
  const [still] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  const body = (
    <svg
      x={-size / 2}
      y={-size / 2}
      width={size}
      height={size}
      viewBox="0 0 128 128"
    >
      <image
        className="bee-frames"
        href={art("extras/abelha-asas")}
        width="512"
        height="128"
      />
    </svg>
  );
  if (still)
    return (
      <g className="garden-bee" transform={`translate(${flower.join(" ")})`}>
        {body}
      </g>
    );
  const [hx, hy] = home;
  const [fx, fy] = flower;
  const out = fx >= hx ? 1 : -1;
  const at = `${fx} ${fy}`;
  return (
    <g className="garden-bee" opacity="0">
      <animate
        attributeName="opacity"
        dur="16s"
        repeatCount="indefinite"
        values="0;1;1;1;1;0;0"
        keyTimes="0;0.06;0.3;0.56;0.78;0.82;1"
      />
      <animateTransform
        attributeName="transform"
        type="translate"
        dur="16s"
        repeatCount="indefinite"
        values={`${hx} ${hy};${hx} ${hy};${at};${fx + 1.5} ${fy - 1.5};${at};${hx} ${hy};${hx} ${hy}`}
        keyTimes="0;0.06;0.3;0.43;0.56;0.8;1"
      />
      <g>
        <animateTransform
          attributeName="transform"
          type="scale"
          dur="16s"
          repeatCount="indefinite"
          calcMode="discrete"
          values={`${out} 1;${-out} 1`}
          keyTimes="0;0.56"
        />
        {body}
      </g>
    </g>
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
  decor = [],
  sign,
  label,
  depth = false,
}: {
  plant: GardenPlant;
  pot: GardenPot;
  stage: number;
  /** Plants in the ground, each in its place (0 to 8), if it has one. */
  beds: {
    plant: GardenPlant;
    pot: GardenPot;
    stage: number;
    slot?: number | null;
  }[];
  level: "vaso" | "canteiro" | "jardim";
  health: Health;
  butterflies?: boolean;
  /** Decorations in the garden. */
  decor?: GardenDecor[];
  /** The words on the little sign. */
  sign?: string;
  label: string;
  /** Depth: the garden turns a little with the finger or the phone's tilt. */
  depth?: boolean;
}) {
  const scene = useRef<SVGSVGElement>(null);
  useDepth(scene, depth);
  // The line in the ground that stays put: what is in front of it moves one
  // way, what is behind it the other.
  const y0 = 165;
  const clip = `garden-clip-${useId().replace(/:/g, "")}`;
  const spots = decorSpots[level];
  // Where each plant stands: the first one in its pot, the others in the
  // bed or in the garden's ground.
  const main =
    level === "vaso"
      ? { x: 160, y: 160 }
      : level === "jardim"
        ? { x: 45, y: 176 }
        : { x: 80, y: 150 };
  // The bed shows its four places; the garden, all nine.
  const placed = placeBeds(
    beds.map((bed) => ({ ...bed, slot: bed.slot ?? null })),
  )
    .filter((bed) => level === "jardim" || bedPlaces.includes(bed.slot))
    .map((bed) => {
      const spot =
        level === "jardim"
          ? hortaSpots[bed.slot]
          : { x: bedSpots[bedPlaces.indexOf(bed.slot)], y: 174, scale: 0.62 };
      const row = level === "jardim" ? bed.slot : bedPlaces.indexOf(bed.slot);
      return { ...bed, ...spot, row };
    });
  // The bee visits a plant in flower, if there is one.
  const flowering = [
    ...(stage >= 5 ? [{ plant, ...main, scale: 1 }] : []),
    ...placed.filter((bed) => bed.stage >= 5),
  ][0];
  const house = spots["casinha-abelhas"];
  const bee =
    decor.includes("casinha-abelhas") && flowering && health !== "seca"
      ? {
          home: [
            house.x + (beeDoor[0] - 512) * PX * house.scale,
            house.y + (beeDoor[1] - 920) * PX * house.scale,
          ] as [number, number],
          flower: [
            flowering.x +
              (flowerSpot[flowering.plant][0] - 512) * PX * flowering.scale,
            flowering.y +
              (flowerSpot[flowering.plant][1] - 920) * PX * flowering.scale,
          ] as [number, number],
          size: level === "vaso" ? 14 : 11,
        }
      : null;
  const decorations = decor.map((item) => (
    <Decor key={item} item={item} spot={spots[item]} sign={sign} />
  ));
  return (
    <svg
      ref={scene}
      className="garden-scene"
      viewBox="0 0 320 230"
      data-depth={depth || undefined}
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
        <g style={depth ? away(-45) : undefined}>
          {/* With depth, the background is a bit bigger: it never shows its
              edges when it moves. */}
          <image
            href={art(`cenario/fundo-${level === "jardim" ? "horta" : level}`)}
            x={depth ? -14 : 0}
            y={depth ? -10 : 0}
            width={depth ? 348 : 320}
            height={depth ? 250 : 230}
            preserveAspectRatio="xMidYMid slice"
          />
        </g>
        <g style={depth ? away(-60) : undefined}>
          <image
            className="garden-sun"
            href={art("extras/sol")}
            x="250"
            y="18"
            width="46"
            height="46"
            opacity={health === "seca" ? 0.35 : 1}
          />
        </g>
        {level === "canteiro" && (
          // The wooden box stands upright: it moves with the plants on top,
          // without leaning.
          <g style={depth ? away(174 - y0) : undefined}>
            <ellipse
              cx={bedX + 1024 * BED}
              cy={bedY + 714 * BED}
              rx={1000 * BED}
              ry={4}
              fill="#3b2f2a"
              opacity={0.16}
            />
            <image
              className="garden-bed"
              href={art("cenario/canteiro")}
              x={bedX}
              y={bedY}
              width={2048 * BED}
              height={768 * BED}
            />
          </g>
        )}
        {level === "jardim" && (
          <g style={depth ? ground(y0) : undefined}>
            <image
              className="garden-bed"
              href={art("cenario/horta")}
              x={hortaX}
              y={hortaY}
              width={2048 * HORTA}
              height={1024 * HORTA}
            />
          </g>
        )}
        <g className="garden-plants">
          {level === "vaso" ? (
            <g style={depth ? away(35) : undefined}>
              <g
                className="garden-zoom"
                style={{
                  transform: `translate(160px, 205px) scale(${potZoom[Math.max(0, Math.min(stage, 5))]}) translate(-160px, -200px)`,
                }}
              >
                {decorations}
                <Pot pot={pot} x={main.x} y={main.y} />
                <Plant plant={plant} stage={stage} x={main.x} y={main.y} />
                {bee && <Bee {...bee} />}
              </g>
            </g>
          ) : (
            [
              {
                key: "main",
                depth: main.y + 39,
                base: main.y + 25,
                node: (
                  <g key="main">
                    <Pot pot={pot} x={main.x} y={main.y} />
                    <Plant plant={plant} stage={stage} x={main.x} y={main.y} />
                  </g>
                ),
              },
              ...placed.map((bed) => ({
                key: `bed-${bed.row}`,
                depth: bed.y,
                base: bed.y,
                node: (
                  <Plant
                    key={`bed-${bed.row}`}
                    plant={bed.plant}
                    stage={bed.stage}
                    x={bed.x}
                    y={bed.y}
                    scale={bed.scale}
                  />
                ),
              })),
              ...decor.map((item, i) => ({
                key: item,
                depth: spots[item].y,
                base: spots[item].y,
                node: decorations[i],
              })),
            ]
              // What stands closer is drawn last, in front.
              .sort((a, b) => a.depth - b.depth)
              // With depth, each one moves as much as its place in the
              // ground: in step with the ground under it.
              .map((item) =>
                depth ? (
                  <g key={item.key} style={away(item.base - y0)}>
                    {item.node}
                  </g>
                ) : (
                  item.node
                ),
              )
          )}
        </g>
        {level !== "vaso" && bee && <Bee {...bee} />}
        {withButterflies && health !== "seca" && (
          <g
            className="garden-butterflies"
            aria-hidden="true"
            style={depth ? away(-20) : undefined}
          >
            {butterflies.map((item) => (
              <Flight key={item.name} x={item.x} y={item.y}>
                <g className="butterfly">
                  <Butterfly name={item.name} />
                </g>
              </Flight>
            ))}
          </g>
        )}
      </g>
    </svg>
  );
}

/*
 * Depth. The scene has two numbers, --s and --t, from -1 to 1 times a small
 * amount: how far the eye moved sideways and up. The ground leans with them
 * (a shear), and each thing standing on it moves as much as the ground under
 * its base, so the plants stay in their holes. The background, far away,
 * moves the other way.
 */
const SIDE = 0.2;
const UP = 0.12;

/** Moves something that stands `d` units in front of the still line. */
function away(d: number): CSSProperties {
  return {
    transform: `translate(calc(var(--s, 0) * ${d}px), calc(var(--t, 0) * ${d}px))`,
  };
}

/** Leans and stretches the ground around the still line `y0`. */
function ground(y0: number): CSSProperties {
  return {
    transform: `translateY(${y0}px) skewX(calc(var(--s, 0) * 1rad)) scaleY(calc(1 + var(--t, 0))) translateY(${-y0}px)`,
  };
}

// The phone asks once (on iPhone) whether the garden may read its tilt.
let tiltAsked = false;

/**
 * Follows the finger (dragging on the garden, in any direction, or the mouse
 * over it) and the phone's tilt, smoothly, and goes back to rest when they
 * stop.
 * Nothing for whoever asked the phone for less motion.
 */
function useDepth(ref: RefObject<SVGSVGElement | null>, on: boolean) {
  useEffect(() => {
    const svg = ref.current;
    if (!on || !svg) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    let aimX = 0;
    let aimY = 0;
    let x = 0;
    let y = 0;
    let frame = 0;
    let tilting = false;
    let base: [number, number] | null = null;
    const step = () => {
      x += (aimX - x) * 0.1;
      y += (aimY - y) * 0.1;
      svg.style.setProperty("--s", (-x * SIDE).toFixed(4));
      svg.style.setProperty("--t", (-y * UP).toFixed(4));
      frame =
        Math.abs(aimX - x) + Math.abs(aimY - y) > 0.002
          ? requestAnimationFrame(step)
          : 0;
    };
    const aim = (nx: number, ny: number) => {
      aimX = clamp(nx);
      aimY = clamp(ny);
      if (!frame) frame = requestAnimationFrame(step);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && !event.buttons) return;
      const box = svg.getBoundingClientRect();
      aim(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        ((event.clientY - box.top) / box.height) * 2 - 1,
      );
    };
    const rest = () => {
      if (!tilting) aim(0, 0);
    };
    const tilt = (event: DeviceOrientationEvent) => {
      if (event.gamma == null || event.beta == null) return;
      // The way the phone is held now is the middle; it follows slowly, so
      // the garden settles when the phone stays still at any angle.
      base = base
        ? [
            base[0] + (event.gamma - base[0]) * 0.02,
            base[1] + (event.beta - base[1]) * 0.02,
          ]
        : [event.gamma, event.beta];
      tilting = true;
      aim((event.gamma - base[0]) / 18, (event.beta - base[1]) / 18);
    };
    // The finger keeps moving the garden even if it slides off the picture,
    // until it lifts.
    const hold = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      svg.setPointerCapture?.(event.pointerId);
      move(event);
    };
    const ask = () => {
      const orientation = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<string>;
      };
      if (tiltAsked || typeof orientation.requestPermission !== "function")
        return;
      tiltAsked = true;
      void orientation.requestPermission().catch(() => undefined);
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerdown", ask);
    svg.addEventListener("pointerdown", hold);
    svg.addEventListener("pointerleave", rest);
    svg.addEventListener("pointerup", rest);
    svg.addEventListener("pointercancel", rest);
    window.addEventListener("deviceorientation", tilt);
    return () => {
      cancelAnimationFrame(frame);
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerdown", ask);
      svg.removeEventListener("pointerdown", hold);
      svg.removeEventListener("pointerleave", rest);
      svg.removeEventListener("pointerup", rest);
      svg.removeEventListener("pointercancel", rest);
      window.removeEventListener("deviceorientation", tilt);
      svg.style.removeProperty("--s");
      svg.style.removeProperty("--t");
    };
  }, [ref, on]);
}
