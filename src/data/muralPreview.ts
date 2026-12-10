import { useEffect, useState } from "react";
import { dreamPages } from "./dreams";
import { renderFreeMural } from "./freeBoard";
import { renderMural } from "./media";
import type { Workspace } from "./model";
import type { Repository } from "./repository";

/** Set when a plan was just made: the home opens with a small reveal. */
export const REVEAL_KEY = "mural-reveal";

/** The page to show on the home: the dream's first page with something on it. */
export function previewPage(data: Workspace, dreamId: string) {
  const all = [
    { id: null as string | null, paper: data.paper },
    ...data.pages.map((page) => ({
      id: page.id as string | null,
      paper: page.paper,
    })),
  ];
  const board = (id: string | null) => {
    const page = id ? data.pages.find((entry) => entry.id === id) : null;
    return page
      ? {
          ...data,
          ...page,
          profile: { ...data.profile, template: page.template },
        }
      : data;
  };
  const filled = (id: string | null) => {
    const view = board(id);
    return view.profile.template === "free"
      ? view.free_items.length > 0
      : view.cards.length > 0;
  };
  const mine = dreamPages(data, dreamId).map((page) => page.id);
  const id = mine.find(filled) ?? all.map((page) => page.id).find(filled);
  return id === undefined ? null : { id, data: board(id) };
}

/** A picture of the mural page, for the home. Empty while there is none. */
export function useMuralPreview(
  data: Workspace,
  repository: Repository,
  dreamId: string,
) {
  const page = previewPage(data, dreamId);
  const key = page
    ? JSON.stringify(page.data.free_items) +
      JSON.stringify(page.data.cards) +
      JSON.stringify(page.data.paper) +
      page.data.profile.template
    : "";
  const [state, setState] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    if (!page) return;
    let live = true;
    let url = "";
    (page.data.profile.template === "free" ? renderFreeMural : renderMural)(
      page.data,
      repository,
    )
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
  return {
    hasMural: !!page,
    pageId: page?.id ?? null,
    url: state?.key === key ? state.url : "",
  };
}
