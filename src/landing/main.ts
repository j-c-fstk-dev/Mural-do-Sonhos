import "./landing.css";

// The buy buttons go to the Hotmart checkout written in the page (so
// Hotmart finds it there), or to VITE_MURAL_BUY_URL when set. The page's own
// tracking parameters (src, sck, utm_*) go along, so Hotmart can tell where
// each sale came from.
const written =
  document.querySelector<HTMLAnchorElement>("[data-buy]")?.href ?? "";
const checkout = import.meta.env.VITE_MURAL_BUY_URL || written;
if (/^https:\/\//.test(checkout)) {
  const url = new URL(checkout);
  for (const [key, value] of new URLSearchParams(location.search))
    if (/^(src|sck|utm_\w+)$/.test(key)) url.searchParams.set(key, value);
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-buy]"))
    link.href = url.toString();
}
