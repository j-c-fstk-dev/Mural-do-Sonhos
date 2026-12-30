import type { ScreenProps } from "../components/ui";
import { StageCheck, StageEditor, StageSheet, StepEditor } from "./StageSheet";
import { StepSheet } from "./StepSheet";
import "./Trail.css";

/** The window open over the path: a step, a stage, or one of their forms. */
export type Sheet =
  /** With done, it opens on the party of the step just finished. */
  | { kind: "step"; id: string; done?: boolean }
  | { kind: "stage" | "check" | "editStep" | "editStage"; id: string }
  | { kind: "newStep"; goalId: string }
  | { kind: "newStage"; dreamId: string };
export type OpenSheet = (sheet: Sheet) => void;

export function TrailSheets({
  store,
  sheet,
  open,
  onClose,
}: ScreenProps & {
  sheet: Sheet | null;
  open: OpenSheet;
  onClose: () => void;
}) {
  if (!sheet) return null;
  const common = { store, open, onClose };
  switch (sheet.kind) {
    case "step":
      return (
        <StepSheet
          key={sheet.id}
          {...common}
          taskId={sheet.id}
          finished={sheet.done}
        />
      );
    case "stage":
      return <StageSheet key={sheet.id} {...common} goalId={sheet.id} />;
    case "check":
      return <StageCheck key={sheet.id} {...common} goalId={sheet.id} />;
    case "editStage":
      return <StageEditor {...common} goalId={sheet.id} />;
    case "newStage":
      return <StageEditor {...common} dreamId={sheet.dreamId} />;
    case "editStep":
      return <StepEditor {...common} taskId={sheet.id} />;
    case "newStep":
      return <StepEditor {...common} goalId={sheet.goalId} />;
  }
}
