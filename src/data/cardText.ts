import type { CSSProperties } from "react";
import type { Card, Workspace } from "./model";
import { fonts } from "./paper";

export type CardTextStyle = Pick<
  Card,
  "font" | "textScale" | "textColor" | "align" | "bold" | "italic"
>;
/** How a phrase card shows its text on the sheet. */
export function cardTextStyle(card: CardTextStyle): CSSProperties {
  return {
    ...(card.font ? { fontFamily: fonts[card.font].family } : {}),
    ...(card.textScale
      ? ({ "--text-scale": card.textScale / 100 } as CSSProperties)
      : {}),
    ...(card.textColor ? { color: card.textColor } : {}),
    ...(card.align ? { textAlign: card.align } : {}),
    ...(card.bold ? { fontWeight: 700 } : {}),
    ...(card.italic ? { fontStyle: "italic" } : {}),
  };
}

/** What the styles need to know about a card, in the editor and at home. */
export function cardLook(
  card: Card,
  template: Workspace["profile"]["template"],
) {
  const photo = card.kind === "image";
  return {
    className: `mural-card ${card.color}`,
    "data-kind": card.kind,
    "data-frame": photo
      ? (card.frame ?? (template === "polaroid" ? "polaroid" : "model"))
      : undefined,
    "data-fill": (photo && card.fill) || undefined,
    "data-length":
      card.kind === "quote"
        ? card.body.length <= 40
          ? "short"
          : card.body.length <= 120
            ? "medium"
            : "long"
        : undefined,
  };
}
