// Build-time dark theme. Every literal color in the app's own stylesheets is
// replaced with a custom property. The light value stays the default, and a
// darker counterpart is derived in OKLCH: same hue, lightness mirrored into a
// deep plum range that never reaches black. Colors added later are themed
// automatically. `overrides` pins hand-tuned dark values for key colors.

type Decl = { value: string };
type Root = {
  source?: { input: { file?: string } };
  walkDecls(callback: (decl: Decl) => void): void;
  append(css: string): void;
};
type Plugin = { postcssPlugin: string; Once(root: Root): void };

type Options = {
  /** Selectors that keep light colors in dark mode, such as the mural sheet. */
  keepLight: string[];
  /** Selectors inside keepLight that go back to dark, such as dialogs. */
  darkAgain: string[];
  /** Hand-tuned dark values, keyed by the light color (lowercase, #rrggbb). */
  overrides?: Record<string, string>;
};

const colorPattern = /#[0-9a-fA-F]{3,8}\b|\b(?:white|black)\b/g;

function normalize(color: string) {
  if (color === "white") return "#ffffff";
  if (color === "black") return "#000000";
  let hex = color.slice(1).toLowerCase();
  if (hex.length <= 4) hex = [...hex].map((c) => c + c).join("");
  return `#${hex}`;
}

const toLinear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const fromLinear = (v: number) =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

function toOklch(r: number, g: number, b: number) {
  [r, g, b] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: Math.atan2(B, A) };
}

function fromOklch(L: number, C: number, H: number) {
  const A = C * Math.cos(H);
  const B = C * Math.sin(H);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) =>
    Math.round(Math.min(1, Math.max(0, fromLinear(Math.max(0, v)))) * 255),
  );
}

// Light UI colors map to dark ones and the reverse. Backgrounds land between
// 0.24 and 0.36 (deep plum, not black); text lands above 0.85.
const lightnessMap: [number, number][] = [
  [0, 0.95],
  [0.3, 0.93],
  [0.45, 0.87],
  [0.55, 0.8],
  [0.65, 0.7],
  [0.75, 0.52],
  [0.85, 0.4],
  [0.92, 0.32],
  [0.96, 0.28],
  [1, 0.245],
];

function mapLightness(L: number) {
  for (let i = 1; i < lightnessMap.length; i++) {
    const [x0, y0] = lightnessMap[i - 1];
    const [x1, y1] = lightnessMap[i];
    if (L <= x1) return y0 + ((L - x0) / (x1 - x0)) * (y1 - y0);
  }
  return lightnessMap[lightnessMap.length - 1][1];
}

const plumHue = (322 * Math.PI) / 180;

export function darkColor(light: string) {
  const hex = light.slice(1);
  const [r, g, b] = [0, 2, 4].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const alpha = hex.length === 8 ? hex.slice(6) : "";
  const { L, C, H } = toOklch(r, g, b);
  // Translucent dark colors are shadows and backdrops: keep them.
  if (alpha && L < 0.5) return light;
  const L2 = mapLightness(L);
  // Near-neutral colors pick up the brand plum so dark grays are not flat.
  const neutral = C < 0.02;
  const C2 = neutral
    ? L2 < 0.5
      ? 0.022
      : 0.012
    : Math.min(C, L2 < 0.5 ? 0.06 : 0.07);
  const rgb = fromOklch(L2, C2, neutral ? plumHue : H);
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}${alpha}`;
}

export function darkTheme(options: Options): Plugin {
  const keepLight = options.keepLight.join(", ");
  const darkAgain = options.darkAgain.join(", ");
  return {
    postcssPlugin: "mural-dark-theme",
    Once(root) {
      const file = root.source?.input.file ?? "";
      if (!/[\\/]src[\\/]/.test(file) || /node_modules/.test(file)) return;
      const used = new Map<string, string>();
      root.walkDecls((decl) => {
        if (decl.value.includes("url(")) return;
        decl.value = decl.value.replace(colorPattern, (match) => {
          const color = normalize(match);
          const name = `--c-${color.slice(1)}`;
          used.set(name, color);
          return `var(${name})`;
        });
      });
      if (!used.size) return;
      const light = [...used].map(([name, color]) => `${name}: ${color};`);
      const dark = [...used].map(
        ([name, color]) =>
          `${name}: ${options.overrides?.[color] ?? darkColor(color)};`,
      );
      root.append(`:root { ${light.join(" ")} }`);
      root.append(
        `:root[data-theme="dark"] { color-scheme: dark; ${dark.join(" ")} }`,
      );
      root.append(
        `:root[data-theme="dark"] :is(${keepLight}) { color-scheme: light; ${light.join(" ")} }`,
      );
      root.append(
        `:root[data-theme="dark"] :is(${keepLight}) :is(${darkAgain}) { color-scheme: dark; ${dark.join(" ")} }`,
      );
    },
  };
}
