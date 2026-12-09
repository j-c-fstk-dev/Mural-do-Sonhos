import { useRef, useState } from "react";
import type { ScreenProps } from "../components/ui";
import type { Workspace } from "./model";

export function pageStore(
  store: ScreenProps["store"],
  pageId: string | null,
): ScreenProps["store"] {
  if (!pageId) return store;

  function view(data: Workspace) {
    const page = data.pages.find((entry) => entry.id === pageId);
    if (!page) throw new Error("Página indisponível.");
    return {
      ...data,
      profile: { ...data.profile, template: page.template },
      cards: page.cards,
      free_items: page.free_items,
      paper: page.paper,
    };
  }

  return {
    ...store,
    data: view(store.data),
    mutate: (recipe, options) =>
      store.mutate((data) => {
        const page = data.pages.find((entry) => entry.id === pageId);
        if (!page) throw new Error("Página indisponível.");
        const draft = view(data);
        recipe(draft);
        page.cards = draft.cards;
        page.free_items = draft.free_items;
        page.paper = draft.paper;
        page.template = draft.profile.template;
        data.gallery = draft.gallery;
        // Gallery files belong to the entire book, including its first page.
        if (options?.removeAssets?.length) {
          const removed = new Set(options.removeAssets);
          data.cards = data.cards.filter(
            (card) => !card.asset_id || !removed.has(card.asset_id),
          );
          data.free_items = data.free_items.filter(
            (item) => item.kind !== "photo" || !removed.has(item.asset_id),
          );
        }
      }, options),
  };
}

/** What a mural page looks like: the part that "Desfazer" brings back. */
type PageState = Pick<Workspace, "cards" | "free_items" | "paper"> & {
  template: Workspace["profile"]["template"];
};
type PageView = Pick<Workspace, "cards" | "free_items" | "paper" | "profile">;

function pageState(view: PageView): PageState {
  return structuredClone({
    cards: view.cards,
    free_items: view.free_items,
    paper: view.paper,
    template: view.profile.template,
  });
}

/** Which fields a change touched, such as "free:<id>:x" or "paper:title". */
function changedFields(before: PageState, after: PageState) {
  const fields: string[] = [];
  if (before.template !== after.template) fields.push("template");
  for (const [key, value] of Object.entries(after.paper))
    if (
      JSON.stringify(value) !==
      JSON.stringify(before.paper[key as keyof PageState["paper"]])
    )
      fields.push(`paper:${key}`);
  for (const [name, list, old] of [
    ["free", after.free_items, before.free_items],
    ["card", after.cards, before.cards],
  ] as const) {
    if (list.length !== old.length) fields.push(`${name}:count`);
    const previous = new Map<string, object>(
      old.map((item) => [item.id, item]),
    );
    for (const item of list) {
      const was = previous.get(item.id) as Record<string, unknown> | undefined;
      if (!was) continue;
      for (const [key, value] of Object.entries(item))
        if (JSON.stringify(value) !== JSON.stringify(was[key]))
          fields.push(`${name}:${item.id}:${key}`);
    }
  }
  return fields.sort().join(" ");
}

export const UNDO_LIMIT = 30;
/**
 * Changes to the same fields closer than this become one step, like
 * typing a title or nudging a photo with the arrows.
 */
const MERGE_MS = 700;

/**
 * Keeps, for each page, the states before the last changes made through
 * the page's store, so "Desfazer" can bring them back. The history lives
 * only while the mural is open. A change that deletes files (a photo
 * removed from the gallery) clears it: the old states could point to them.
 */
export function useMuralHistory(
  store: ScreenProps["store"],
  pageId: string | null,
) {
  const stacks = useRef(
    new Map<string, { state: PageState; at: number; fields: string }[]>(),
  );
  // How many steps each page can undo, copied from the stacks for rendering.
  const [sizes, setSizes] = useState<Record<string, number>>({});
  function sync() {
    setSizes(
      Object.fromEntries(
        [...stacks.current].map(([page, stack]) => [page, stack.length]),
      ),
    );
  }
  const key = pageId ?? "first";
  const scoped = pageStore(store, pageId);
  const tracked: ScreenProps["store"] = {
    ...scoped,
    mutate: async (recipe, options) => {
      let before: PageState | null = null;
      let after: PageState | null = null;
      await scoped.mutate((draft) => {
        before = pageState(draft);
        recipe(draft);
        after = pageState(draft);
      }, options);
      if (options?.removeAssets?.length) {
        stacks.current.clear();
        sync();
        return;
      }
      if (!before || !after) return;
      const fields = changedFields(before, after);
      if (!fields) return;
      const stack = stacks.current.get(key) ?? [];
      const last = stack.at(-1);
      const now = Date.now();
      if (last && last.fields === fields && now - last.at < MERGE_MS)
        last.at = now;
      else stack.push({ state: before, at: now, fields });
      stacks.current.set(key, stack.slice(-UNDO_LIMIT));
      sync();
    },
  };
  const canUndo = !!sizes[key];
  async function undo() {
    const stack = stacks.current.get(key);
    const entry = stack?.at(-1);
    if (!stack || !entry) return false;
    await scoped.mutate((draft) => {
      draft.cards = structuredClone(entry.state.cards);
      draft.free_items = structuredClone(entry.state.free_items);
      draft.paper = structuredClone(entry.state.paper);
      draft.profile.template = entry.state.template;
    });
    stack.pop();
    sync();
    return true;
  }
  return { store: tracked, canUndo, undo };
}
