import { compactEditor } from "../features/useCompactEditor";

const KEY = "mural:sheet-width";

/** The editor's sheet was last this wide, on a screen this wide. */
export function rememberSheetWidth(width: number) {
  if (width > 0)
    localStorage.setItem(
      KEY,
      JSON.stringify({ width, screen: window.innerWidth }),
    );
}

/**
 * The width to lay the sheet out at, so that it looks as it was left in the
 * editor. On a screen of another size, about what the editor would use.
 */
export function sheetWidth(available: number) {
  try {
    const last = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (last?.screen === window.innerWidth && last.width > 0)
      return last.width as number;
  } catch {
    // Nothing saved that can be read.
  }
  // On phones and tablets the editor's sheet takes the screen's whole width.
  return compactEditor() ? window.innerWidth - 16 : available;
}
