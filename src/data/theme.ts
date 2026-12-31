import { useEffect, useState } from "react";

export type ThemeChoice = "auto" | "light" | "dark";
const key = "mural:theme";
const media = "(prefers-color-scheme: dark)";
// Status bar color for each theme; matches the header background.
const barColor = { light: "#fffaf6", dark: "#2b222d" };

export function readThemeChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : "auto";
  } catch {
    return "auto";
  }
}

export function applyTheme(choice: ThemeChoice) {
  const dark =
    choice === "dark" || (choice === "auto" && matchMedia(media).matches);
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", barColor[theme]);
}

export function useTheme() {
  const [choice, setChoice] = useState(readThemeChoice);
  useEffect(() => {
    applyTheme(choice);
    if (choice !== "auto") return;
    const query = matchMedia(media);
    const update = () => applyTheme("auto");
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [choice]);
  function choose(next: ThemeChoice) {
    try {
      if (next === "auto") localStorage.removeItem(key);
      else localStorage.setItem(key, next);
    } catch {
      // The choice still applies until the page is reloaded.
    }
    setChoice(next);
  }
  return [choice, choose] as const;
}
