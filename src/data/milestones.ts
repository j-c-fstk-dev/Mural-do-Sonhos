import type { Workspace } from "./model";

/** What the person has already done in the app, by the names of the counts. */
export function milestones(data: Workspace) {
  if (!data.profile.age_confirmed) return [];
  const dreams = [data.dream, ...data.other_dreams];
  const done: Record<string, boolean> = {
    app_entrou: true,
    app_sonho:
      dreams.some((dream) => !!dream.description) ||
      Object.values(data.ai_journeys).some((journey) => !!journey.answers[0]),
    app_caminho: data.goals.length > 0,
    app_compromisso: dreams.some((dream) => !!dream.commitment),
    app_primeiro_passo: data.events.some((event) => event.kind === "completed"),
    app_etapa: data.goals.some((goal) => !!goal.reached_at),
    app_realizou: dreams.some((dream) => !!dream.achieved_at),
    app_mural: [data, ...data.pages].some(
      (page) => page.cards.length > 0 || page.free_items.length > 0,
    ),
    app_planta: !!data.garden.plant,
    app_diario: data.diary.length > 0,
  };
  return Object.keys(done).filter((name) => done[name]);
}

/** Which returns to count: 1, 7 and 30 days or more after the first day. */
export function returns(first: string, today: string) {
  const days = (Date.parse(today) - Date.parse(first)) / 86_400_000;
  return [1, 7, 30]
    .filter((after) => days >= after)
    .map((after) => `app_voltou_${after}`);
}

/**
 * The mark of a link that passed through go.hotmart.com: Hotmart receives
 * `src=igbio` and hands it to the page as `hsrc`, in base64.
 */
export function hotmartSource(search: string) {
  try {
    return atob(new URLSearchParams(search).get("hsrc") ?? "");
  } catch {
    return "";
  }
}

/** Where a visit came from: the link's own mark, or the site before this. */
export function visitSource(search: string, referrer: string) {
  const params = new URLSearchParams(search);
  const mark = (
    params.get("src") ||
    params.get("utm_source") ||
    hotmartSource(search)
  )
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  if (mark) return mark;
  let host = "";
  try {
    host = new URL(referrer).hostname;
  } catch {
    // Opened directly.
  }
  const known = ["instagram", "facebook", "tiktok", "youtube", "google"];
  return (
    known.find((name) => host.split(".").includes(name)) ??
    (host ? "outro-site" : "")
  );
}
