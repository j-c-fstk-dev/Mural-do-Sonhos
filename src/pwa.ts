import { useEffect, useState } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallStatus = "idle" | "pending" | "accepted" | "dismissed" | "error";

function isAppWindow() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function useAppInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(isAppWindow);
  const [status, setStatus] = useState<InstallStatus>("idle");

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const capturePrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const markInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      setStatus("idle");
    };
    const checkDisplayMode = () => {
      if (isAppWindow()) markInstalled();
    };
    window.addEventListener("beforeinstallprompt", capturePrompt);
    window.addEventListener("appinstalled", markInstalled);
    displayMode.addEventListener("change", checkDisplayMode);
    return () => {
      window.removeEventListener("beforeinstallprompt", capturePrompt);
      window.removeEventListener("appinstalled", markInstalled);
      displayMode.removeEventListener("change", checkDisplayMode);
    };
  }, []);

  async function install() {
    if (!prompt || installed || status === "pending") return;
    setPrompt(null);
    setStatus("pending");
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      setStatus(outcome);
    } catch {
      setStatus("error");
    }
  }

  return { available: !!prompt && !installed, installed, status, install };
}

/**
 * Moves to the new version and reloads the page. The plugin reloads only
 * when the new version was found during this visit: on a phone it usually
 * came in an earlier one and was left waiting, and then nothing reloaded.
 * So the page reloads as soon as the new version takes over, or after a few
 * seconds at the latest.
 */
export async function applyUpdate(
  updateServiceWorker: (reload?: boolean) => Promise<void>,
) {
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };
  const sw = navigator.serviceWorker;
  sw?.addEventListener("controllerchange", reload, { once: true });
  window.setTimeout(reload, 4000);
  await updateServiceWorker(true).catch(() => undefined);
  // The waiting version, even if the plugin did not see it.
  const registration = await sw?.getRegistration().catch(() => undefined);
  registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  if (!registration?.waiting && !registration?.installing) reload();
}

/** The version on the site, while there is an update to offer. */
export function useNewVersion(wanted: boolean) {
  const [version, setVersion] = useState("");
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void (async () => {
      const answer = await fetch("/version.json", { cache: "no-store" });
      const { version: found } = await answer.json();
      if (live && /^\d+\.\d+\.\d+$/.test(found)) setVersion(found);
    })().catch(() => {
      // Offline: the notice goes without the number.
    });
    return () => {
      live = false;
    };
  }, [wanted]);
  return version;
}
