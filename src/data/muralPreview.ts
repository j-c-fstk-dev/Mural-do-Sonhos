import { useEffect, useState } from "react";
import { dreamPages, pageName } from "./dreams";
import { renderFreeMural } from "./freeBoard";
import { renderMural } from "../components/muralPicture";
import type { Workspace } from "./model";
import type { Repository } from "./repository";

/** A page of the mural to look at; `id` is null for the first one. */
export type PreviewPage = { id: string | null; name: string; data: Workspace };

/** The pages of the mural with something on them, in order. */
export function previewPages(data: Workspace): PreviewPage[] {
  return [
    { id: null, name: pageName(data.paper, 1), data },
    ...data.pages.map((page, index) => ({
      id: page.id,
      name: pageName(page.paper, index + 2),
      data: {
        ...data,
        ...page,
        profile: { ...data.profile, template: page.template },
      },
    })),
  ].filter(({ data: view }) =>
    view.profile.template === "free"
      ? view.free_items.length > 0
      : view.cards.length > 0,
  );
}

const KEY = "mural:home-page";

/** The person chose this page to stay in front on the home, on this device. */
export function rememberHomePage(dreamId: string, pageId: string | null) {
  localStorage.setItem(KEY, JSON.stringify({ dreamId, pageId }));
}

/**
 * The page that opens in front on the home: the one the person chose for
 * this dream, or else the dream's first page. Returns its position.
 */
export function homePageIndex(
  data: Workspace,
  pages: PreviewPage[],
  dreamId: string,
) {
  try {
    const last = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const chosen = pages.findIndex((page) => page.id === last?.pageId);
    if (last?.dreamId === dreamId && chosen >= 0) return chosen;
  } catch {
    // Nothing saved that can be read.
  }
  const mine = new Set(dreamPages(data, dreamId).map((page) => page.id));
  return Math.max(
    0,
    pages.findIndex((page) => mine.has(page.id)),
  );
}

/** The page as a picture, to share or to show. */
export function pagePicture(data: Workspace, repository: Repository) {
  return (data.profile.template === "free" ? renderFreeMural : renderMural)(
    data,
    repository,
  );
}

/** A free page as a picture; empty until it is painted. */
export function usePagePicture(
  { data }: PreviewPage,
  repository: Repository,
  enabled: boolean,
) {
  const key = enabled
    ? JSON.stringify([data.free_items, data.cards, data.paper])
    : "";
  const [state, setState] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    let url = "";
    pagePicture(data, repository)
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setState({ key, url });
      })
      .catch(() => {});
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
    // The key says when the page changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, repository]);
  return key && state?.key === key ? state.url : "";
}
