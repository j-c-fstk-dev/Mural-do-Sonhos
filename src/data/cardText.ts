import type { CSSProperties } from "react";
import type { Card } from "./model";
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
