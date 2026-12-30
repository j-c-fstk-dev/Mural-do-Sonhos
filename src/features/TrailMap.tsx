import { ArrowDown, ArrowUp, Check, Plus, Star, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
const SIGN = 96;
const STEP = 112;
const PLANT = 200;
const DREAM = 300;
/** How far from the left each step stands, so the path winds. */
const bends = [34, 60, 72, 60, 34, 22];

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
      const place = { step, x: bends[turn % bends.length], y };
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
  line.push([50, y + DREAM / 2]);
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
                style={{ bottom: sign + 12 }}
                onClick={() => open({ kind: "stage", id: goal.id })}
              >
                <span>
                  Etapa {number}
                  {state === "done" && " · conquistada"}
                  {sessions && ` · sessões ${sessions.done}/${sessions.total}`}
                </span>
                <strong>{goal.title}</strong>
              </button>
              <ol>
                {steps.map(({ step, x, y: at }, index) => {
                  const done = step.status === "done";
                  const current = step.id === trail.step?.id && !paused;
                  const left = x < 50;
                  return (
                    <li key={step.id}>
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
                            `calc(${left ? x : 100 - x}% - 34px)`,
                          // A button only fills the space with a width.
                          width: `calc(${left ? 100 - x : x}% + 26px)`,
                        }}
                        onClick={() => open({ kind: "step", id: step.id })}
                      >
                        <span className="trail-stone" aria-hidden="true">
                          {done ? (
                            <Check size={30} strokeWidth={3.2} />
                          ) : current ? (
                            <Star size={28} fill="currentColor" />
                          ) : (
                            index + 1
                          )}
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
                {checking && <em>Conferir a etapa</em>}
              </button>
              {[0, 1].map((side) => (
                <img
                  key={side}
                  className="trail-decor"
                  src={art(
                    `enfeites/${decorations[(number * 2 + side) % decorations.length]}`,
                  )}
                  alt=""
                  loading="lazy"
                  style={{
                    bottom: plant + 2 + side * 34,
                    [side ? "right" : "left"]: side ? "13%" : "14%",
                  }}
                />
              ))}
            </li>
          );
        })}
      </ol>
      <div className="trail-dream" style={{ bottom: top, height: DREAM }}>
        <img src={art("extras/sol")} alt="" className="trail-sun" />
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
