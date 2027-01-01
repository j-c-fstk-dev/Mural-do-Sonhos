import "./landing.css";
import { hotmartSource, visitSource } from "../data/milestones";
import { count, countOnce } from "../data/metrics";
import { setupTry } from "./try";

// The buy buttons go to the Hotmart checkout written in the page (so
// Hotmart finds it there), or to VITE_MURAL_BUY_URL when set. The page's own
// tracking parameters (src, sck, utm_*) go along, so Hotmart can tell where
// each sale came from.
const written =
  document.querySelector<HTMLAnchorElement>("[data-buy]")?.href ?? "";
const checkout = import.meta.env.VITE_MURAL_BUY_URL || written;
const buyLinks = document.querySelectorAll<HTMLAnchorElement>("[data-buy]");
if (/^https:\/\//.test(checkout)) {
  const url = new URL(checkout);
  for (const [key, value] of new URLSearchParams(location.search))
    if (/^(src|sck|utm_\w+)$/.test(key)) url.searchParams.set(key, value);
  // The mark of a link that came through Hotmart goes back to it as it was.
  const mark = hotmartSource(location.search);
  if (mark && !url.searchParams.has("src")) url.searchParams.set("src", mark);
  for (const link of buyLinks) link.href = url.toString();
}

// Anonymous counts, at most once a day each: how far people read, and what
// they tap (docs/METRICAS.md).
const today = new Date().toLocaleDateString("en-CA");
const source = visitSource(location.search, document.referrer);
countOnce("site_visita", source, today);
const parts: [string, string][] = [
  [".lp-screens", "site_viu_telas"],
  ["#preco", "site_viu_preco"],
  [".lp-faq", "site_viu_duvidas"],
];
const seen = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      const part = parts.find(([selector]) => target.matches(selector));
      if (!isIntersecting || !part) continue;
      seen.unobserve(target);
      countOnce(part[1], source, today);
    }
  },
  // The part reached the middle of the screen.
  { rootMargin: "0px 0px -50% 0px" },
);
for (const [selector] of parts) {
  const element = document.querySelector(selector);
  if (element) seen.observe(element);
}
for (const link of buyLinks)
  link.addEventListener("click", () =>
    countOnce("site_clicou_comprar", source, today),
  );
document
  .querySelector("[data-enter]")
  ?.addEventListener("click", () =>
    countOnce("site_clicou_entrar", source, today),
  );
for (const item of document.querySelectorAll<HTMLDetailsElement>("[data-faq]"))
  item.addEventListener("toggle", () => {
    if (item.open) count("site_abriu_duvida", item.dataset.faq);
  });

// The path tried here goes along with the purchase, in place of any "sck" the
// page came with: where the sale came from is in "src".
const ownSck = new URLSearchParams(location.search).get("sck");
setupTry({
  onPath(mark) {
    for (const link of buyLinks) {
      const url = new URL(link.href);
      if (mark || ownSck) url.searchParams.set("sck", mark || ownSck!);
      else url.searchParams.delete("sck");
      link.href = url.toString();
    }
  },
  onTried(path) {
    countOnce("site_testou_sonho", source, today);
    count("site_viu_caminho", path ?? "sem-caminho");
  },
});
