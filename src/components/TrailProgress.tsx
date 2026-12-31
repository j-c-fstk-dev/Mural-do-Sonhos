import type { Trail } from "../data/trail";

/** The whole path in one line: a piece per stage, filled as steps are done. */
export function TrailProgress({ trail }: { trail: Trail }) {
  return (
    <div
      className="trail-progress"
      role="progressbar"
      aria-label="Passos feitos até o sonho"
      aria-valuemin={0}
      aria-valuemax={Math.max(1, trail.total)}
      aria-valuenow={trail.done}
    >
      {trail.stages.map((stage) => (
        <span key={stage.goal.id} data-state={stage.state}>
          <i
            style={{
              width: `${stage.state === "done" ? 100 : stage.steps.length ? (stage.done / stage.steps.length) * 100 : 0}%`,
            }}
          />
        </span>
      ))}
    </div>
  );
}
