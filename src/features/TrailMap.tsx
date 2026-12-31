import { ArrowDown, ArrowUp, Check, Plus, Star, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TrailArt, type TrailPiece } from "../components/TrailArt";
import type { ScreenProps } from "../components/ui";
import { decor, type GardenDecor } from "../data/garden";
import type { Trail } from "../data/trail";
import { currentRoutine, routineProgress } from "../data/routines";
import { StagePlant } from "./StagePlant";
import type { OpenSheet } from "./TrailSheets";

const art = (path: string) => `${import.meta.env.BASE_URL}jardim/${path}.webp`;
const decorations = Object.keys(decor) as GardenDecor[];

// Heights of each piece of the path, from the ground up, in pixels.
const START = 34;
const SIGN = 142;
const STEP = 112;
const PLANT = 200;
const DREAM = 520;
/** Where the gate of the dream stands, above the last stage. */
const GATE = 64;
/** How far from the left each step stands, so the path winds. */
const bends = [34, 60, 72, 60, 34, 22];
/** What grows in the free corner beside the step of each bend. */
const beside: (TrailPiece | null)[] = [
  "flores-chao",
  "arbusto",
  null,
  "flores-chao",
  "arbusto",
  null,
];

type Point = [x: number, y: number];

function pathThrough(points: Point[], height: number) {
  return points
    .map(([x, y], index) => {
      const top = height - y;
      if (!index) return `M${x} ${top}`;
      const [px, py] = points[index - 1];
      const middle = (height - py + top) / 2;
      return `C${px} ${middle} ${x} ${middle} ${x} ${top}`;
    })
    .join("");
}

/** Where each piece of the path stands, from the ground up. */
function layPath(trail: Trail) {
  let y = START;
  let turn = 0;
  const line: Point[] = [[50, 0]];
  // The path is colored as far as the person has come.
  let walked = 1;
  const stages = trail.stages.map((stage) => {
    const sign = y;
    line.push([50, y + SIGN / 2]);
    if (stage.state !== "ahead") walked = line.length;
    y += SIGN;
    const steps = stage.steps.map((step) => {
      const place = {
        step,
        x: bends[turn % bends.length],
        y,
        grows: beside[turn % bends.length],
      };
      turn += 1;
      line.push([place.x, y + STEP / 2]);
      if (step.status === "done" || step.id === trail.step?.id)
        walked = line.length;
      y += STEP;
      return place;
    });
    const plant = y;
    line.push([50, y + 40]);
    if (stage.state === "done") walked = line.length;
    y += PLANT;
    return { stage, sign, steps, plant };
  });
  const top = y;
  line.push([50, y + GATE + 12]);
  if (trail.finished) walked = line.length;
  const height = y + DREAM;
  return { line, walked, stages, top, height };
}

/**
 * The path to the dream, from the ground up: every stage has its sign, its
 * steps, and a plant at the end that grows as the steps are done.
 */
export function TrailMap({
  store,
  trail,
  dream,
  achieved,
  paused,
  open,
  onDream,
  onNewStage,
}: ScreenProps & {
  trail: Trail;
  dream: string;
  achieved: boolean;
  paused: boolean;
  open: OpenSheet;
  onDream: () => void;
  onNewStage: () => void;
}) {
  const now = useRef<HTMLButtonElement>(null);
  // Where the step of now is, when it is out of sight.
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const showNow = (behavior: ScrollBehavior) =>
    now.current?.scrollIntoView({ block: "center", behavior });
  // The path opens where the person is.
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      now.current?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  // It follows the person to the next step, too.
  const followed = useRef(false);
  const target = trail.step?.id ?? trail.stage?.goal.id ?? "dream";
  useEffect(() => {
    if (!now.current) return;
    if (followed.current)
      now.current.scrollIntoView({ block: "center", behavior: "smooth" });
    followed.current = true;
    const watch = new IntersectionObserver(
      ([entry]) =>
        setAway(
          entry.isIntersecting
            ? null
            : entry.boundingClientRect.top < 0
              ? "up"
              : "down",
        ),
      { rootMargin: "-60px 0px -60px 0px" },
    );
    watch.observe(now.current);
    return () => watch.disconnect();
  }, [target]);

  const { line, walked, stages, top, height } = layPath(trail);

  return (
    <div className="trail-map" style={{ height }}>
      <svg
        className="trail-line"
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d={pathThrough(line, height)} />
        <path
          className="trail-line-walked"
          d={pathThrough(line.slice(0, walked), height)}
        />
      </svg>
      <ol className="trail-stages" aria-label="Etapas do sonho">
        {stages.map(({ stage, sign, steps, plant }) => {
          const { goal, number, state } = stage;
          const checking = state === "now" && !trail.step;
          const routine = goal.reached_at ? undefined : currentRoutine(goal);
          const sessions = routine && routineProgress(routine);
          const growth =
            state === "done"
              ? 5
              : stage.steps.length
                ? Math.floor((stage.done / stage.steps.length) * 4)
                : 0;
          return (
            <li key={goal.id}>
              <button
                type="button"
                className="trail-sign"
                data-state={state}
                style={{ bottom: sign + 4 }}
                onClick={() => open({ kind: "stage", id: goal.id })}
              >
                <TrailArt piece="placa-etapa" />
                <span>
                  Etapa {number}
                  {state === "done" && " · conquistada"}
                  {sessions && ` · sessões ${sessions.done}/${sessions.total}`}
                </span>
                <strong>{goal.title}</strong>
              </button>
              <ol>
                {steps.map(({ step, x, y: at, grows }, index) => {
                  const done = step.status === "done";
                  const current = step.id === trail.step?.id && !paused;
                  const left = x < 50;
                  return (
                    <li key={step.id}>
                      {grows && (
                        <TrailArt
                          piece={grows}
                          className="trail-grows"
                          style={{
                            bottom: at + 4,
                            [left ? "left" : "right"]: 0,
                          }}
                        />
                      )}
                      <button
                        ref={step.id === trail.step?.id ? now : undefined}
                        type="button"
                        className="trail-step"
                        data-state={done ? "done" : current ? "now" : "ahead"}
                        data-side={left ? "right" : "left"}
                        aria-current={current ? "step" : undefined}
                        style={{
                          bottom: at,
                          [left ? "left" : "right"]:
                            `calc(${left ? x : 100 - x}% - 42px)`,
                          // A button only fills the space with a width.
                          width: `calc(${left ? 100 - x : x}% + 34px)`,
                        }}
                        onClick={() => open({ kind: "step", id: step.id })}
                      >
                        <span className="trail-stone" aria-hidden="true">
                          <TrailArt
                            piece={
                              done
                                ? "pedra-feita"
                                : current
                                  ? "pedra-agora"
                                  : "pedra-depois"
                            }
                          />
                          <span>
                            {done ? (
                              <Check size={27} strokeWidth={3.6} />
                            ) : current ? (
                              <Star size={25} fill="currentColor" />
                            ) : (
                              index + 1
                            )}
                          </span>
                        </span>
                        <span className="trail-label">
                          {current && <em>Agora</em>}
                          <span>{step.title}</span>
                          {done && <span className="sr-only"> (feito)</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <button
                ref={checking ? now : undefined}
                type="button"
                className="trail-plant"
                data-state={checking ? "now" : state}
                style={{ bottom: plant }}
                aria-label={
                  state === "done"
                    ? `Etapa ${number} conquistada`
                    : `Conferir a etapa ${number}: ${goal.title}`
                }
                onClick={() =>
                  open({
                    kind:
                      state === "done" || stage.done < stage.steps.length
                        ? "stage"
                        : "check",
                    id: goal.id,
                  })
                }
              >
                <StagePlant store={store} number={number} stage={growth} />
                <TrailArt
                  piece={state === "done" ? "presente-aberto" : "presente"}
                  className="trail-gift"
                  style={{ [number % 2 ? "left" : "right"]: "100%" }}
                />
                {checking && <em>Conferir a etapa</em>}
              </button>
              <TrailArt
                piece="arvore"
                className="trail-tree"
                style={{
                  bottom: plant + 14,
                  [number % 2 ? "right" : "left"]: 0,
                }}
              />
              <img
                className="trail-decor"
                src={art(
                  `enfeites/${decorations[number % decorations.length]}`,
                )}
                alt=""
                loading="lazy"
                style={{
                  bottom: plant + 2,
                  [number % 2 ? "left" : "right"]: "15%",
                }}
              />
            </li>
          );
        })}
      </ol>
      <div className="trail-dream" style={{ bottom: top, height: DREAM }}>
        <TrailArt piece="nuvem-1" className="trail-cloud" />
        <TrailArt piece="nuvem-2" className="trail-cloud" />
        <TrailArt
          piece="portal-sonho"
          className="trail-gate"
          style={{ bottom: GATE }}
        />
        {(["left", "right"] as const).map((side) => (
          <TrailArt
            key={side}
            piece="arbusto"
            className="trail-gate-bush"
            style={{ bottom: GATE - 14, [side]: "calc(50% - 176px)" }}
          />
        ))}
        <button
          ref={trail.finished ? now : undefined}
          type="button"
          data-achieved={achieved || undefined}
          onClick={onDream}
        >
          <Trophy size={26} aria-hidden="true" />
          <span>{achieved ? "Sonho realizado" : "Meu sonho"}</span>
          <strong>{dream}</strong>
        </button>
        {!achieved && !paused && (
          <button type="button" className="trail-new" onClick={onNewStage}>
            <Plus size={16} /> Nova etapa
          </button>
        )}
      </div>
      {away && (
        <button
          type="button"
          className="trail-back"
          onClick={() => showNow("smooth")}
        >
          {away === "up" ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
          Onde estou
        </button>
      )}
    </div>
  );
}
