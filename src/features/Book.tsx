import {
  boardHeight,
  newPageFormat,
  type MuralOrientation,
} from "../data/muralFormat";
import { fitItem, itemHeight } from "../data/freeBoard";
import { rememberSheetWidth } from "../data/sheetWidth";
import { EditorDock, type EditContext, type EditTool } from "./EditorDock";
import type { LibraryKind } from "./ItemToolbar";

type EditorTab = "page" | "photos" | "text";
import {
  brandPapers,
  brandPaperUrl,
  DEFAULT_BRAND_PAPER,
} from "../data/brandAssets";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronLeft,
  Compass,
  ImagePlus,
  ChevronRight,
  LayoutTemplate,
  Images,
  PanelRight,
  FilePlus2,
  ListChecks,
  Smile,
  Palette,
  Type,
  Undo2,
} from "lucide-react";
import { Feedback, Modal, type ScreenProps } from "../components/ui";
import { useAssetImage } from "../data/useAssetImage";
import { compressImage } from "../data/media";
import { AutoMural } from "./AutoMural";
import { MuralReady } from "./MuralReady";
import { useMuralHistory } from "../data/book";
import {
  allDreams,
  boardDream,
  goalsOutsideDream,
  setBoardDream,
} from "../data/dreams";
import { makeId, type Paper, type Workspace } from "../data/model";
import { fonts, paperPresets, textures } from "../data/paper";
import { useAction } from "../data/useAction";
import { layouts } from "./layouts";
import { Mural } from "./Mural";
import { FirstMuralGuide, type FirstMuralTarget } from "./FirstMuralGuide";
import { EditorGuide } from "./EditorGuide";

export function Book({
  store,
  compact,
  sidebar,
  closeMobileSidebar,
  editorVisible,
  openMenu,
  rememberMenu,
}: ScreenProps & {
  compact: boolean;
  sidebar: HTMLElement | null;
  closeMobileSidebar: () => void;
  editorVisible: boolean;
  openMenu: () => void;
  rememberMenu: () => void;
}) {
  const [compose, setCompose] = useState(false);
  const [pickedPaper, setPickedPaper] = useState(false);
  const [guidedAssembly, setGuidedAssembly] = useState(false);
  const [hadPhotos] = useState(() =>
    store.data.profile.template === "free"
      ? store.data.free_items.some((item) => item.kind === "photo")
      : store.data.cards.some((card) => card.kind === "image"),
  );
  const [assembled, setAssembled] = useState("");
  const [chooseLayout, setChooseLayout] = useState(false);
  const [showTools, setShowTools] = useState(
    () => !store.data.profile.editor_guide_seen || window.innerWidth > 900,
  );
  const [replayGuide, setReplayGuide] = useState(false);
  const [dock, setDock] = useState<{
    page: string;
    context: EditContext;
    tool: EditTool | null;
  } | null>(null);
  const openTools = useCallback(() => setShowTools(true), []);
  // A tap anywhere outside the sheet (and its editing panels) puts the
  // editing tools away.
  const [dismiss, setDismiss] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  useEffect(() => {
    if (!editorVisible) return;
    const down = (event: PointerEvent) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        target.closest(
          // Undo keeps the item chosen, to see the change come back.
          ".free-paper, .mural-grid, .template-overlay, .item-toolbar, .book-mobile-dock, #book-inspector, dialog, .guide-focus, .editor-guide, .book-undo",
        )
      )
        return;
      setDock(null);
      setDismiss((value) => value + 1);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [editorVisible]);
  const titleInput = useRef<HTMLInputElement>(null);
  const patternInput = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const [inspector, setInspector] = useState<HTMLDivElement | null>(null);
  const [direction, setDirection] = useState<"next" | "previous">("next");
  const action = useAction();
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const pageId = store.data.profile.active_page;
  const history = useMuralHistory(store, pageId);
  // The data here only changes once it is saved: a new version of the pages
  // is a mural that was just saved. Turning the page changes nothing.
  const {
    cards,
    free_items,
    paper: firstPaper,
    pages: otherPages,
  } = store.data;
  const version = JSON.stringify([
    store.data.profile.template,
    cards,
    free_items,
    firstPaper,
    otherPages,
  ]);
  const [saved, setSaved] = useState({ version, count: 0 });
  if (saved.version !== version) setSaved({ version, count: saved.count + 1 });
  const scoped = history.store;
  const pages = [null, ...store.data.pages.map((page) => page.id)];
  const index = pages.indexOf(pageId);
  const paper = scoped.data.paper;
  // Only a dream the person linked to this page shows as its dream.
  const pageDream = paper.dreamId ? boardDream(store.data, paper) : null;
  const namedDream = pageDream?.description ? pageDream : null;
  const dreamChoices = allDreams(store.data).filter(
    (dream) =>
      dream.description && (!dream.archived || dream.id === namedDream?.id),
  );
  const { url: importedPatternUrl } = useAssetImage(
    paper.patternId,
    store.repository,
  );
  const brandUrl =
    !paper.patternId && paper.brandPaper ? brandPaperUrl(paper.brandPaper) : "";
  const patternUrl = importedPatternUrl || brandUrl;
  const title =
    paper.title ||
    (!pageId ? (namedDream?.description ?? "") : "") ||
    `Página ${index + 1}`;
  const firstChoice =
    !store.data.profile.layout_chosen &&
    !pageId &&
    !store.data.cards.length &&
    !store.data.free_items.length &&
    store.data.profile.template === "scrapbook";

  const template = scoped.data.profile.template;
  const dockPage = `${pageId ?? "first"}:${template}`;
  const activeDock = dock?.page === dockPage ? dock : null;
  function setContext(context: EditContext) {
    // A layout's card has all its options next to it, on the sheet.
    if (context === "card-photo" || context === "card-text")
      return setDock(null);
    setDock(
      context === "paper" && activeDock?.tool
        ? null
        : { page: dockPage, context, tool: null },
    );
  }

  // The editor panel on the left: the page, the photos, the texts.
  const [tab, setTab] = useState<EditorTab>("photos");
  const [ready, setReady] = useState(false);
  const [photoSlot, setPhotoSlot] = useState<HTMLDivElement | null>(null);
  const [textSlot, setTextSlot] = useState<HTMLDivElement | null>(null);
  const library = { photos: photoSlot, text: textSlot };
  const tabOf = (target?: string): EditorTab | null =>
    target === "photos"
      ? "photos"
      : target === "text" || target === "stickers"
        ? "text"
        : target === "layout"
          ? "page"
          : null;
  /** "Adicionar foto/texto/figurinha": the library, open at that part. */
  function showLibrary(kind: LibraryKind) {
    setTab(tabOf(kind)!);
    openMenu();
    window.setTimeout(() => {
      const part = document.querySelector<HTMLElement>(
        `#book-sidebar [data-library="${kind}"]`,
      );
      part?.scrollIntoView({ block: "start", behavior: "smooth" });
      (
        part?.querySelector<HTMLElement>("[data-library-focus]") ??
        part?.querySelector<HTMLElement>("button:not(:disabled), input")
      )?.focus({ preventScroll: true });
    }, 120);
  }
  /** A toolbar button that needs the full panel: open it at that field. */
  function openTool(context: EditContext, tool: EditTool) {
    if (compact) setDock({ page: dockPage, context, tool });
    else openTools();
    window.setTimeout(() => {
      const field = document.querySelector<HTMLElement>(
        `#book-inspector [data-dock-field="${tool}"]`,
      );
      field?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      field
        ?.querySelector<HTMLElement>("input, select, textarea, button")
        ?.focus({ preventScroll: true });
    }, 80);
  }
  const guideTools = useCallback(
    (target?: string) => {
      if (!compact) openTools();
      else if (target === "first-format")
        setDock({ page: dockPage, context: "paper", tool: "paper" });
      else if (target === "first-dream")
        setDock({ page: dockPage, context: "paper", tool: "title" });
      else if (target === "paper" || target === "shapes" || target === "layers")
        setDock({ page: dockPage, context: "paper", tool: null });
    },
    [compact, dockPage, openTools],
  );
  const firstGuide =
    editorVisible &&
    !pageId &&
    !firstChoice &&
    !store.data.profile.editor_guide_seen &&
    !replayGuide;
  const guiding = editorVisible && !firstChoice && replayGuide;
  const onGuideTarget = useCallback(
    (target: FirstMuralTarget) => {
      const library = target === "text" || target === "stickers";
      if (library) {
        setTab("text");
        openMenu();
      } else if (compact) closeMobileSidebar();
      if (
        target === "first-title" ||
        target === "first-dream" ||
        target === "first-paper" ||
        target === "first-format"
      ) {
        if (compact)
          setDock({
            page: dockPage,
            context: "paper",
            tool:
              target === "first-title" || target === "first-dream"
                ? "title"
                : "paper",
          });
        else openTools();
      } else if (compact) setDock(null);
    },
    [openMenu, closeMobileSidebar, compact, dockPage, openTools],
  );
  useEffect(() => {
    const stageElement = stage.current;
    const editorElement = editor.current;
    const sheet = stageElement?.querySelector(".free-paper, .mural-grid");
    if (!sheet || !stageElement || !editorElement) return;
    const measure = () => {
      // The home shows the page at this same width.
      if (sheet.matches(".mural-grid"))
        rememberSheetWidth(sheet.parentElement!.clientWidth);
      editorElement.style.setProperty(
        "--sheet-height",
        `${sheet.getBoundingClientRect().height}px`,
      );
      editorElement.style.setProperty(
        "--sheet-top",
        `${Math.max(0, sheet.getBoundingClientRect().top - stageElement.getBoundingClientRect().top)}px`,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(sheet);
    observer.observe(stageElement);
    stageElement.addEventListener("animationend", measure);
    measure();
    return () => {
      observer.disconnect();
      stageElement.removeEventListener("animationend", measure);
    };
  }, [pageId, template]);

  const undoRef = useRef(undo);
  useEffect(() => {
    undoRef.current = undo;
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.shiftKey ||
        event.altKey ||
        event.key.toLowerCase() !== "z"
      )
        return;
      const target = event.target as HTMLElement | null;
      // Inside a text field, Ctrl+Z undoes the typing, as usual.
      if (target?.closest("input, textarea, select, [contenteditable='true']"))
        return;
      if (document.querySelector("[role='dialog']")) return;
      event.preventDefault();
      undoRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function undo() {
    if (!history.canUndo || action.pending) return;
    setAssembled("");
    void action.run(() => history.undo(), "Desfeito.");
  }

  function finishGuide() {
    if (compact) {
      setDock(null);
      closeMobileSidebar();
    } else rememberMenu();
    setReplayGuide(false);
    if (!store.data.profile.editor_guide_seen)
      void action.run(() =>
        store.mutate((data) => {
          data.profile.editor_guide_seen = true;
        }),
      );
  }

  function changePage(offset: number) {
    const target = pages[index + offset];
    if (target === undefined || action.pending) return;
    setAssembled("");
    setDirection(offset > 0 ? "next" : "previous");
    void action.run(() =>
      store.mutate((data) => {
        data.profile.active_page = target;
      }),
    );
  }

  function addPage(completeGuide = false) {
    setAssembled("");
    setDirection("next");
    void action
      .run(() =>
        store.mutate((data) => {
          const id = makeId();
          data.pages.push({
            id,
            template: "free",
            cards: [],
            free_items: [],
            // A new page belongs to the same dream as the page before it,
            // if the person linked that one.
            paper: {
              ...paper,
              title: "",
              orientation: paper.orientation ?? newPageFormat(),
              columns: 2,
              dreamId: paper.dreamId ?? null,
            },
          });
          data.profile.active_page = id;
          if (completeGuide) data.profile.editor_guide_seen = true;
        }),
      )
      .then((ok) => {
        if (ok && completeGuide) {
          if (compact) closeMobileSidebar();
          else rememberMenu();
          setDock(null);
        }
      });
  }

  function selectLayout(
    template: Workspace["profile"]["template"],
    start?: "photos" | "guide",
  ) {
    void action
      .run(() =>
        store.mutate((data) => {
          const page = pageId
            ? data.pages.find((page) => page.id === pageId)!
            : null;
          const board = page ?? data;
          const before = page ? page.template : data.profile.template;
          // The first page gets a format. A page that had none stays as it
          // is, but a free one always looked like landscape.
          if (!board.paper.orientation) {
            if (before === "free") board.paper.orientation = "landscape";
            else if (firstChoice && !board.cards.length) {
              board.paper.orientation = newPageFormat();
              board.paper.columns = 2;
            }
          }
          if (page) page.template = template;
          else data.profile.template = template;
          data.profile.layout_chosen = true;
          if (firstChoice) data.profile.editor_guide_seen = start !== "guide";
        }),
      )
      .then((ok) => {
        if (ok) {
          setChooseLayout(false);
          if (start === "photos") setCompose(true);
          closeMobileSidebar();
        }
      });
  }

  function importPattern(file: File) {
    void action.run(async () => {
      const asset = await compressImage(file);
      await store.mutate(
        (data) => {
          if (data.patterns.length >= 40)
            throw new Error(
              "Você já guardou 40 imagens de fundo. Apague uma para colocar outra.",
            );
          const active = pageId
            ? data.pages.find((page) => page.id === pageId)
            : data;
          if (!active) throw new Error("Esta página não está mais disponível.");
          data.patterns.push({
            id: asset.id,
            label:
              file.name.replace(/\.[^.]+$/, "").slice(0, 500) || "Minha imagem",
          });
          active.paper.patternId = asset.id;
          active.paper.patternFit = "cover";
          active.paper.brandPaper = null;
        },
        { assets: [asset] },
      );
    }, "Imagem colocada no fundo da folha.");
  }

  function deletePattern(id: string) {
    if (
      !confirm(
        "Apagar esta imagem? As folhas que usam ela voltam ao papel anterior.",
      )
    )
      return;
    void action.run(
      () =>
        store.mutate(
          (data) => {
            data.patterns = data.patterns.filter(
              (pattern) => pattern.id !== id,
            );
            for (const page of [data, ...data.pages])
              if (page.paper.patternId === id) page.paper.patternId = null;
          },
          { removeAssets: [id] },
        ),
      "Imagem apagada.",
    );
  }

  /** The page has something on it, so it can be ready. */
  const hasContent =
    scoped.data.cards.length > 0 || scoped.data.free_items.length > 0;
  async function changeDream(dreamId: string | null) {
    const lost = goalsOutsideDream(store.data, pageId, dreamId).length;
    if (
      lost &&
      !confirm(
        lost === 1
          ? "Um recorte desta página está ligado a uma etapa de outro sonho e vai perder essa ligação. Continuar?"
          : `${lost} recortes desta página estão ligados a etapas de outro sonho e vão perder essa ligação. Continuar?`,
      )
    )
      return false;
    return action.run(
      () => store.mutate((data) => setBoardDream(data, pageId, dreamId)),
      dreamId ? "Página ligada ao sonho." : "Página sem sonho.",
    );
  }

  function chooseDream() {
    if (compact) setDock({ page: dockPage, context: "paper", tool: "title" });
    else openTools();
    window.setTimeout(() => document.getElementById("page-dream")?.focus(), 80);
  }

  function updatePaper(patch: Partial<Paper>) {
    void action
      .run(() => scoped.mutate((data) => Object.assign(data.paper, patch)))
      .then((ok) => {
        if (
          ok &&
          ("texture" in patch ||
            "background" in patch ||
            "brandPaper" in patch ||
            "patternId" in patch)
        )
          setPickedPaper(true);
      });
  }

  function changeOrientation(orientation: MuralOrientation | undefined) {
    void action.run(() =>
      scoped.mutate((data) => {
        const before = boardHeight(data.paper.orientation);
        const after = boardHeight(orientation);
        data.paper.orientation = orientation;
        data.paper.columns = 2;
        if (before === after) return;
        data.free_items = data.free_items.map((item) => {
          const height = itemHeight(item);
          const center = ((item.y + height / 2) * after) / before;
          const next =
            item.kind !== "text" && height > after
              ? { ...item, height: after, width: (item.width * after) / height }
              : item;
          return fitItem(
            next,
            item.x,
            center - itemHeight(next) / 2,
            next.width,
            after,
          );
        });
      }),
    );
  }

  const toolContents = (
    <>
      <div ref={setInspector} />
      <details className="book-tool" data-dock-group="paper" open>
        <summary data-guide="paper">Título e papel</summary>
        <div data-dock-field="title" data-guide="first-title">
          <label>
            Título da página
            <input
              key={`${pageId ?? "first"}:${namedDream?.id ?? ""}`}
              ref={titleInput}
              defaultValue={
                paper.title || (!pageId ? (namedDream?.description ?? "") : "")
              }
              maxLength={4000}
              onBlur={(event) => {
                const value = event.currentTarget.value.trim();
                if (value !== paper.title) updatePaper({ title: value });
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </label>
          {firstGuide && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                const value = titleInput.current?.value.trim();
                if (value !== undefined && value !== paper.title)
                  updatePaper({ title: value });
              }}
            >
              Salvar título
            </button>
          )}
          <label data-guide="first-dream">
            Sonho desta página
            <select
              id="page-dream"
              value={namedDream?.id ?? ""}
              disabled={action.pending}
              onChange={(event) => changeDream(event.target.value || null)}
            >
              {dreamChoices.map((dream) => (
                <option key={dream.id} value={dream.id}>
                  {dream.description}
                  {dream.archived ? " · Pausado" : ""}
                </option>
              ))}
              <option value="">Nenhum sonho</option>
            </select>
          </label>
          <label>
            Fonte do título
            <select
              value={paper.titleFont}
              onChange={(event) =>
                updatePaper({
                  titleFont: event.target.value as Paper["titleFont"],
                })
              }
            >
              {Object.entries(fonts).map(([key, choice]) => (
                <option key={key} value={key}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
          <div className="book-colors">
            <label>
              Cor do título{" "}
              <input
                type="color"
                value={paper.titleColor}
                onChange={(event) =>
                  updatePaper({ titleColor: event.target.value })
                }
              />
            </label>
          </div>
        </div>
        <div data-dock-field="paper">
          <label data-guide="first-format">
            Formato da página
            <select
              value={
                paper.orientation ?? (template === "free" ? "landscape" : "")
              }
              onChange={(event) =>
                changeOrientation(
                  (event.target.value || undefined) as
                    MuralOrientation | undefined,
                )
              }
            >
              {template !== "free" && <option value="">Ajustar à tela</option>}
              <option value="portrait">Retrato · celular (9:16)</option>
              <option value="landscape">Paisagem (4:3)</option>
            </select>
          </label>
          {template !== "free" && !paper.orientation && (
            <p className="small muted">
              Esta página muda de forma em cada aparelho. Para ficar sempre
              igual, escolha Retrato ou Paisagem.
            </p>
          )}
          <div data-guide="first-paper">
            <label>
              Cor do fundo{" "}
              <input
                type="color"
                value={paper.background}
                onChange={(event) =>
                  updatePaper({
                    background: event.target.value,
                    patternId: null,
                    brandPaper: null,
                  })
                }
              />
            </label>
            <label>
              Desenho do papel
              <select
                value={paper.texture}
                onChange={(event) =>
                  updatePaper({
                    texture: event.target.value as Paper["texture"],
                    patternId: null,
                    brandPaper: null,
                  })
                }
              >
                {Object.entries(textures).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="book-presets" aria-label="Ideias de papel">
              {paperPresets.map(({ label, ...preset }) => (
                <button
                  key={label}
                  type="button"
                  title={label}
                  aria-label={label}
                  data-texture={preset.texture}
                  aria-pressed={
                    !paper.patternId &&
                    !paper.brandPaper &&
                    preset.background === paper.background &&
                    preset.texture === paper.texture
                  }
                  style={{ backgroundColor: preset.background }}
                  onClick={() =>
                    updatePaper({
                      ...preset,
                      patternId: null,
                      brandPaper: null,
                    })
                  }
                />
              ))}
            </div>
            <details className="brand-papers" open>
              <summary>Fundos da marca</summary>
              <div className="brand-paper-grid" aria-label="Fundos da marca">
                {brandPapers.map(({ id, label }) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={!paper.patternId && paper.brandPaper === id}
                    title={label}
                    onClick={() =>
                      updatePaper({ brandPaper: id, patternId: null })
                    }
                  >
                    <img src={brandPaperUrl(id)} alt="" loading="lazy" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </details>
            <button
              type="button"
              className="secondary"
              disabled={action.pending || store.data.patterns.length >= 40}
              onClick={() => patternInput.current?.click()}
            >
              <ImagePlus size={17} /> Colocar uma imagem de fundo
            </button>
            <input
              ref={patternInput}
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Colocar uma imagem de fundo"
              disabled={action.pending || store.data.patterns.length >= 40}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) importPattern(file);
              }}
            />
            {store.data.patterns.length > 0 && (
              <>
                <label>
                  Imagens de fundo guardadas
                  <select
                    value={paper.patternId ?? ""}
                    disabled={action.pending}
                    onChange={(event) =>
                      updatePaper({
                        patternId: event.target.value || null,
                        brandPaper: null,
                      })
                    }
                  >
                    <option value="">Sem imagem</option>
                    {store.data.patterns.map((pattern) => (
                      <option key={pattern.id} value={pattern.id}>
                        {pattern.label}
                      </option>
                    ))}
                  </select>
                </label>
                {paper.patternId && (
                  <fieldset className="pattern-fit">
                    <legend>Como mostrar a imagem</legend>
                    <div className="pattern-fit-options">
                      {(
                        [
                          ["cover", "Cobrir a folha"],
                          ["contain", "Sem cortar"],
                          ["repeat", "Repetir, como estampa"],
                        ] as const
                      ).map(([fit, label]) => (
                        <button
                          key={fit}
                          className="chip"
                          type="button"
                          aria-pressed={paper.patternFit === fit}
                          disabled={action.pending}
                          onClick={() => updatePaper({ patternFit: fit })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                {paper.patternId && (
                  <button
                    className="text-button"
                    type="button"
                    disabled={action.pending}
                    onClick={() => deletePattern(paper.patternId!)}
                  >
                    Apagar esta imagem
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </details>
    </>
  );

  return (
    <>
      {sidebar &&
        createPortal(
          <section
            className="editor-panel"
            aria-labelledby="editor-panel-title"
          >
            <h2 id="editor-panel-title" className="editor-panel-title">
              <Palette size={16} aria-hidden="true" /> Editar o mural
            </h2>
            <div
              className="editor-tabs"
              role="tablist"
              aria-label="Partes do editor"
            >
              {(
                [
                  ["page", "Página", LayoutTemplate],
                  ["photos", "Fotos", Images],
                  ["text", "Texto", Type],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`editor-tab-${id}`}
                  aria-controls={`editor-part-${id}`}
                  aria-selected={tab === id}
                  data-guide={id === "page" ? "layout" : undefined}
                  onClick={() => setTab(id)}
                >
                  <Icon size={17} aria-hidden="true" /> {label}
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              id="editor-part-page"
              aria-labelledby="editor-tab-page"
              className="editor-part"
              hidden={tab !== "page"}
            >
              <p className="small muted">
                Modelo desta página:{" "}
                <strong>
                  {template === "free"
                    ? "Livre"
                    : (layouts.find((layout) => layout.id === template)?.name ??
                      "Recortes")}
                </strong>
              </p>
              <button
                type="button"
                className="secondary editor-part-button"
                onClick={() => setChooseLayout(true)}
              >
                <LayoutTemplate size={17} aria-hidden="true" /> Trocar o modelo
                da página
              </button>
              <button
                type="button"
                className="secondary editor-part-button"
                onClick={() => openTool("paper", "title")}
              >
                <Type size={17} aria-hidden="true" /> Título da página
              </button>
              <button
                type="button"
                className="secondary editor-part-button"
                onClick={() => openTool("paper", "paper")}
              >
                <Palette size={17} aria-hidden="true" /> Fundo e papel
              </button>
              <button
                type="button"
                className="secondary editor-part-button"
                disabled={action.pending}
                onClick={() => addPage()}
              >
                <FilePlus2 size={17} aria-hidden="true" /> Nova página
              </button>
            </div>
            <div
              role="tabpanel"
              id="editor-part-photos"
              aria-labelledby="editor-tab-photos"
              className="editor-part"
              data-library="photos"
              hidden={tab !== "photos"}
              ref={setPhotoSlot}
            />
            <div
              role="tabpanel"
              id="editor-part-text"
              aria-labelledby="editor-tab-text"
              className="editor-part"
              hidden={tab !== "text"}
              ref={setTextSlot}
            />
          </section>,
          sidebar,
        )}
      {editorVisible && firstChoice && !chooseLayout && (
        <Modal
          title="Como quer começar seu mural?"
          onClose={() => selectLayout("scrapbook")}
        >
          <div className="book-start-actions">
            <button
              disabled={action.pending}
              onClick={() => selectLayout("scrapbook", "photos")}
            >
              Montar com minhas fotos
            </button>
            <button className="secondary" onClick={() => setChooseLayout(true)}>
              Escolher um modelo
            </button>
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() => selectLayout("scrapbook", "guide")}
            >
              Seguir guia passo a passo
            </button>
          </div>
          <Feedback action={action} />
        </Modal>
      )}
      {editorVisible && chooseLayout && (
        <Modal
          title="Escolha um modelo"
          onClose={() => {
            if (firstChoice) selectLayout(scoped.data.profile.template);
            else setChooseLayout(false);
          }}
        >
          <div className="book-layout-options layout-options">
            {layouts.map((layout) => (
              <button
                key={layout.id}
                className={`layout-option ${scoped.data.profile.template === layout.id ? "active" : ""}`}
                aria-label={layout.name}
                aria-description={layout.description}
                aria-pressed={scoped.data.profile.template === layout.id}
                type="button"
                disabled={action.pending}
                onClick={() => selectLayout(layout.id)}
              >
                <span
                  className={`layout-preview ${layout.id}`}
                  aria-hidden="true"
                >
                  {Array.from({ length: 6 }, (_, marker) => (
                    <i key={marker} />
                  ))}
                </span>
                <span className="book-layout-name">
                  {layout.name}{" "}
                  {scoped.data.profile.template === layout.id && (
                    <Check size={14} />
                  )}
                </span>
                <small>{layout.description}</small>
              </button>
            ))}
          </div>
          <p className="small muted">
            Use Livre para montar a folha do seu jeito. Nos outros modelos, é só
            preencher os espaços.
          </p>
          <Feedback action={action} />
        </Modal>
      )}
      {compose && (
        <AutoMural
          store={scoped}
          onClose={() => setCompose(false)}
          onComplete={(count) => {
            setCompose(false);
            setAssembled(
              count === 1
                ? "Uma foto colocada na folha."
                : count
                  ? `${count} fotos colocadas na folha.`
                  : "As fotos escolhidas já estão na folha.",
            );
            if (count > 0) setGuidedAssembly(true);
            closeMobileSidebar();
          }}
        />
      )}
      {ready && (
        <MuralReady
          dreams={dreamChoices.filter((dream) => !dream.archived)}
          linked={namedDream}
          newDreamHref={`#/novo-sonho/mural/${pageId ?? "primeira"}`}
          action={action}
          onLink={changeDream}
          onClose={() => setReady(false)}
        />
      )}
      <div className="book-toolbar">
        <div
          className="book-pagination"
          data-guide="pages"
          aria-label="Páginas do caderno"
        >
          <button
            className="icon-button"
            aria-label="Página anterior"
            disabled={index === 0 || action.pending}
            onClick={() => changePage(-1)}
          >
            <ChevronLeft size={21} />
          </button>
          <span role="status" className="book-page-status" title={title}>
            {title === `Página ${index + 1}` ? (
              `Página ${index + 1} de ${pages.length}`
            ) : (
              <>
                <span className="book-page-name">{title}</span>{" "}
                <span className="book-page-count">
                  {index + 1} de {pages.length}
                </span>
              </>
            )}
          </span>
          <button
            className="icon-button"
            aria-label="Próxima página"
            disabled={index >= pages.length - 1 || action.pending}
            onClick={() => changePage(1)}
          >
            <ChevronRight size={21} />
          </button>
        </div>
        <button
          type="button"
          className="text-button book-undo"
          aria-label="Desfazer"
          aria-keyshortcuts="Control+Z"
          title="Desfazer a última mudança nesta página (Ctrl+Z)"
          disabled={!history.canUndo || action.pending}
          onClick={undo}
        >
          <Undo2 size={17} aria-hidden="true" />
          {!compact && " Desfazer"}
        </button>
        <button
          type="button"
          className="text-button book-help-button"
          aria-label="Passo a passo do mural"
          title="Passo a passo do mural"
          aria-expanded={guiding || firstGuide}
          disabled={firstGuide}
          onClick={() => setReplayGuide(true)}
        >
          <ListChecks size={17} aria-hidden="true" />
          {!compact && " Passo a passo do mural"}
        </button>
        {hasContent && !firstGuide && (
          <button
            type="button"
            className="book-ready"
            disabled={action.pending}
            onClick={() => setReady(true)}
          >
            {!compact && <Check size={17} aria-hidden="true" />} Está pronto
          </button>
        )}
        {!compact && (
          <button
            className="text-button"
            aria-controls="book-inspector"
            aria-expanded={showTools}
            onClick={() => setShowTools(!showTools)}
          >
            <PanelRight size={19} />{" "}
            {showTools ? "Fechar ferramentas" : "Abrir ferramentas"}
          </button>
        )}
        <div
          className="book-add-bar"
          role="group"
          aria-label="Adicionar ao mural"
          data-guide="add"
        >
          {/* Building the page: the quickest way first, then piece by piece. */}
          <button
            type="button"
            className="book-add-button book-assemble"
            data-guide="assemble"
            onClick={() => {
              setAssembled("");
              setCompose(true);
            }}
          >
            <Images size={17} aria-hidden="true" /> Montar com fotos
          </button>
          <span className="book-add-label">ou adicione:</span>
          {(
            [
              ["photos", "foto", "Foto", ImagePlus],
              ["text", "texto", "Texto", Type],
              ["stickers", "figurinha", "Figurinha", Smile],
            ] as const
          ).map(([kind, name, text, Icon]) => (
            <button
              key={kind}
              type="button"
              className="book-add-button"
              aria-label={`Adicionar ${name}`}
              onClick={() => showLibrary(kind)}
            >
              <Icon size={17} aria-hidden="true" /> {text}
            </button>
          ))}
          <button
            type="button"
            className="book-add-button"
            aria-label="Adicionar página"
            disabled={action.pending || firstGuide}
            onClick={() => addPage()}
          >
            <FilePlus2 size={17} aria-hidden="true" /> Página
          </button>
        </div>
      </div>
      {firstGuide && (
        <FirstMuralGuide
          completed={[
            !!paper.title.trim(),
            true,
            true,
            pickedPaper ||
              paper.background !== "#fcf8ee" ||
              paper.texture !== "dots" ||
              (paper.brandPaper !== null &&
                paper.brandPaper !== DEFAULT_BRAND_PAPER) ||
              !!paper.patternId,
            (guidedAssembly || hadPhotos) &&
              (template === "free"
                ? scoped.data.free_items.some((item) => item.kind === "photo")
                : scoped.data.cards.some((card) => card.kind === "image")),
            scoped.data.free_items.some((item) => item.kind === "sticker"),
            scoped.data.free_items.some(
              (item) => item.kind === "text" && item.body.trim(),
            ),
          ]}
          hasDreams={dreamChoices.length > 0}
          hidden={chooseLayout || compose}
          pending={action.pending}
          onSkip={finishGuide}
          onTarget={onGuideTarget}
          onNewPage={() => addPage(true)}
        />
      )}
      <Feedback action={action} />
      <div className="mural-saved" role="status">
        {saved.count > 0 && (
          <span key={saved.count}>
            <Check size={16} aria-hidden="true" /> Mural salvo
          </span>
        )}
      </div>
      {assembled && (
        <p role="status" className="notice success book-assembled">
          {assembled}
        </p>
      )}
      <div
        className="book-editor"
        ref={editor}
        onClickCapture={(event) => {
          if (
            assembled &&
            event.target instanceof Element &&
            event.target.closest(".empty-slot")
          )
            setAssembled("");
        }}
      >
        <div className="book-stage" ref={stage}>
          <section
            onTouchStart={(event) => {
              const target = event.target as HTMLElement;
              if (
                event.touches.length !== 1 ||
                target.closest("button, input, select, textarea, a")
              )
                return;
              const touch = event.touches[0];
              swipe.current = { x: touch.clientX, y: touch.clientY };
            }}
            onTouchCancel={() => {
              swipe.current = null;
            }}
            onTouchEnd={(event) => {
              const start = swipe.current;
              swipe.current = null;
              const end = event.changedTouches[0];
              if (!start || !end) return;
              const dx = end.clientX - start.x;
              if (
                Math.abs(dx) > 60 &&
                Math.abs(end.clientY - start.y) < Math.abs(dx) / 2
              )
                changePage(dx < 0 ? 1 : -1);
            }}
            key={pageId ?? "first"}
            className={`book-leaf book-leaf-${direction}`}
            data-pattern={!!patternUrl}
            data-pattern-fit={importedPatternUrl ? paper.patternFit : undefined}
            data-brand-paper={!!brandUrl}
            style={
              patternUrl
                ? ({
                    "--page-pattern": `url("${patternUrl}")`,
                  } as CSSProperties)
                : undefined
            }
            aria-label={title}
          >
            {namedDream ? (
              <a
                className="book-dream"
                href={`#/plano/sonho/${namedDream.id}`}
                title="Ver a trilha deste sonho"
              >
                <Compass size={16} aria-hidden="true" />
                <span className="book-dream-label">Sonho:</span>
                <span className="book-dream-name">
                  {namedDream.description}
                </span>
              </a>
            ) : dreamChoices.length ? (
              <button
                type="button"
                className="text-button book-dream-choose"
                disabled={firstGuide}
                onClick={chooseDream}
              >
                <Compass size={17} /> Ligar a um sonho
              </button>
            ) : null}
            {editingTitle ? (
              <input
                className="book-page-title book-page-title-input"
                aria-label="Título da página"
                autoFocus
                maxLength={4000}
                defaultValue={
                  paper.title ||
                  (!pageId ? (namedDream?.description ?? "") : "")
                }
                placeholder={`Página ${index + 1}`}
                style={{
                  fontFamily: fonts[paper.titleFont].family,
                  color: paper.titleColor,
                }}
                onFocus={(event) => event.currentTarget.select()}
                onBlur={(event) => {
                  const value = event.currentTarget.value.trim();
                  setEditingTitle(false);
                  if (value !== paper.title) updatePaper({ title: value });
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") setEditingTitle(false);
                }}
              />
            ) : (
              <h1
                className="book-page-title"
                tabIndex={-1}
                style={{
                  fontFamily: fonts[paper.titleFont].family,
                  color: paper.titleColor,
                }}
              >
                {/* Tap the title to write a new one, right there. */}
                <button
                  type="button"
                  className="book-title-edit"
                  title="Toque para mudar o título"
                  onClick={() => setEditingTitle(true)}
                >
                  {title}
                </button>
              </h1>
            )}
            <Mural
              key={scoped.data.profile.template}
              store={scoped}
              library={library}
              inspector={inspector}
              closeMobileSidebar={closeMobileSidebar}
              showInspector={openTools}
              onContext={compact ? setContext : undefined}
              openTool={openTool}
              dismiss={dismiss}
            />
          </section>
        </div>
        {compact ? (
          <EditorDock
            context={activeDock?.context ?? null}
            tool={activeDock?.tool ?? null}
            free={template === "free"}
            onTool={(tool) => {
              if (activeDock) setDock({ ...activeDock, tool });
            }}
          >
            {toolContents}
          </EditorDock>
        ) : (
          <aside
            id="book-inspector"
            className="book-inspector"
            hidden={!showTools}
            aria-label="Painel de edição"
          >
            <h2 className="book-tools-heading">Ferramentas</h2>
            {toolContents}
          </aside>
        )}
      </div>
      {guiding && (
        <EditorGuide
          free={template === "free"}
          hasDreams={dreamChoices.length > 0}
          onFinish={finishGuide}
          openMenu={(target) => {
            const part = tabOf(target);
            if (part) setTab(part);
            openMenu();
          }}
          openTools={guideTools}
          compact={compact}
          closeMenu={closeMobileSidebar}
          hidden={chooseLayout || compose}
        />
      )}
    </>
  );
}
