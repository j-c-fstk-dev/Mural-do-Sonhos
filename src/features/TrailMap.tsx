import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DreamLight, TrailDot, TrailFlag } from "../components/TrailMark";
import type { Trail } from "../data/trail";
import { currentRoutine, routineProgress } from "../data/routines";
import type { OpenSheet } from "./TrailSheets";

// Heights of each piece of the path, from the ground up, in pixels.
const START = 34;
const SIGN = 124;
const STEP = 112;
const FLAG = 150;
const DREAM = 440;
/** Where the light of the dream is, above the last stage. */
const LIGHT = 150;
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
      const place = {
        step,
        x: bends[turn % bends.length],
        y,
      };
      turn += 1;
      line.push([place.x, y + STEP / 2]);
      if (step.status === "done" || step.id === trail.step?.id)
        walked = line.length;
      y += STEP;
      return place;
    });
    const flag = y;
    line.push([50, y + FLAG / 2]);
    if (stage.state === "done") walked = line.length;
    y += FLAG;
    return { stage, sign, steps, flag };
  });
  const top = y;
  line.push([50, y + LIGHT]);
  if (trail.finished) walked = line.length;
  const height = y + DREAM;
  return { line, walked, stages, top, height };
}

/**
 * The path to the dream, from the ground up: every stage has its sign, its
 * steps as dots, and a flag at the end.
 */
export function TrailMap({
  trail,
  dream,
  achieved,
  paused,
  open,
  onDream,
}: {
  trail: Trail;
  dream: string;
  achieved: boolean;
  paused: boolean;
  open: OpenSheet;
  onDream: () => void;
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
        {stages.map(({ stage, sign, steps, flag }) => {
          const { goal, number, state } = stage;
          const checking = state === "now" && !trail.step;
          const routine = goal.reached_at ? undefined : currentRoutine(goal);
          const sessions = routine && routineProgress(routine);
          return (
            <li key={goal.id}>
              <button
                type="button"
                className="trail-sign"
                data-state={state}
                style={{ bottom: sign + SIGN / 2 }}
                onClick={() => open({ kind: "stage", id: goal.id })}
              >
                <span>
                  Etapa {number}
                  {state === "done" && " · conquistada"}
                  {stage.sessions.length > 0 &&
                    ` · ${stage.sessions.length} ${stage.sessions.length === 1 ? "sessão" : "sessões"}`}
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
                            `calc(${left ? x : 100 - x}% - 42px)`,
                          // A button only fills the space with a width.
                          width: `calc(${left ? 100 - x : x}% + 34px)`,
                        }}
                        onClick={() => open({ kind: "step", id: step.id })}
                      >
                        <TrailDot
                          state={done ? "done" : current ? "now" : "ahead"}
                          number={index + 1}
                          part={
                            step.days &&
                            (step.day_checks?.length ?? 0) / step.days
                          }
                        />
                        <span className="trail-label">
                          {current && <em>Agora</em>}
                          <span>{step.title}</span>
                          {step.days && !done && (
                            <small>
                              {step.day_checks?.length ?? 0} de {step.days} dias
                            </small>
                          )}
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
                className="trail-end"
                data-state={checking ? "now" : state}
                style={{ bottom: flag }}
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
                <TrailFlag
                  state={state === "done" ? "done" : checking ? "now" : "ahead"}
                />
                {checking && <em>Conferir a etapa</em>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="trail-dream" style={{ bottom: top, height: DREAM }}>
        <button
          ref={trail.finished ? now : undefined}
          type="button"
          data-achieved={achieved || undefined}
          onClick={onDream}
        >
          <DreamLight achieved={achieved} />
          <span className="dream-name">
            <span>{achieved ? "Sonho realizado" : "Meu sonho"}</span>
            <strong>{dream}</strong>
          </span>
        </button>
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
