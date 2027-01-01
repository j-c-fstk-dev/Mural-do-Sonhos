import { listenForTaps } from "./data/sounds";
import { gardenPreviewEnabled } from "./data/gardenPreview";
import { allDreams, focusDream } from "./data/dreams";
import { useCompactEditor } from "./features/useCompactEditor";
import { useAction } from "./data/useAction";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarCheck,
  ChevronRight,
  ArrowLeft,
  Cloud,
  CloudAlert,
  CloudOff,
  Compass,
  Images,
  LoaderCircle,
  PanelLeft,
  BookOpen,
  History as HistoryIcon,
  Lightbulb,
  MessageCircle,
  Settings as SettingsIcon,
  Sparkles,
  Sprout,
  NotebookPen,
  UserRound,
  X,
} from "lucide-react";
import { buyUrl } from "./data/access";
import type { Account } from "./features/AccountGate";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useWorkspace } from "./data/useWorkspace";
import { localDate, type Workspace } from "./data/model";
import { countOnce, firstDay, metricsAvailable } from "./data/metrics";
import { milestones, returns } from "./data/milestones";
import { backupIsDue, useBackupInfo } from "./data/backupInfo";
import { useTheme } from "./data/theme";
import {
  markPushSeen,
  pushChanged,
  readPushSettings,
  syncPushGarden,
  syncPushNote,
  syncPushSessions,
} from "./data/push";
import {
  checkCloudCopy,
  cloudOn,
  cloudPhotosOn,
  cloudTick,
  useCloudStatus,
} from "./data/cloud";
import { Feedback } from "./components/ui";
import { Book } from "./features/Book";
import { IntroModal, IntroScreen } from "./features/Intro";
import "./Book.css";
import { NewDream } from "./features/NewDream";
import { Plan } from "./features/Plan";
import { History, Today } from "./features/Today";
import { Review } from "./features/Review";
import { Garden, GardenCelebration } from "./features/Garden";
import { GardenPreview } from "./features/GardenPreview";
import { Diary } from "./features/Diary";
import { Prompts } from "./features/Prompts";
import { SendFeedback } from "./features/SendFeedback";
import { Settings } from "./features/Settings";
import { applyUpdate, useAppInstall, useNewVersion } from "./pwa";
import "./App.css";
import "./features/Garden.css";
import "./features/GardenPage.css";
const routes = [
  { path: "/", name: "Início", icon: CalendarCheck },
  { path: "/plano", name: "Meus sonhos", icon: Compass, group: "Realizar" },
  {
    path: "/jornada",
    name: "Planejar meu sonho",
    icon: BookOpen,
    group: "Realizar",
  },
  { path: "/mural", name: "Meu mural", icon: Images, group: "Visualizar" },
  {
    path: "/prompts",
    name: "Criar imagens com IA",
    icon: Lightbulb,
    group: "Visualizar",
  },
  { path: "/jardim", name: "Meu jardim", icon: Sprout, group: "Acompanhar" },
  {
    path: "/diario",
    name: "Meu diário",
    icon: NotebookPen,
    group: "Acompanhar",
  },
  { path: "/revisao", name: "Minha semana", icon: Sparkles, menu: false },
  {
    path: "/historico",
    name: "O que já fiz",
    icon: HistoryIcon,
    group: "Acompanhar",
  },
  { path: "/ajustes", name: "Cópias e ajustes", icon: SettingsIcon },
  { path: "/contato", name: "Erros e sugestões", icon: MessageCircle },
];
// The menu, in the order of the app: realize the dream, see it, follow it.
const menuGroups = ["Realizar", "Visualizar", "Acompanhar"] as const;
function currentRoute() {
  const route = location.hash.slice(1) || "/";
  // "Hoje" became the home of the app.
  return route === "/hoje" || stepLink(route) ? "/" : route;
}
/** #/passo/<id>, from a reminder; with /feito, "Já fiz" was tapped on it. */
function stepLink(route = location.hash.slice(1)) {
  const [, id, done] = route.match(/^\/passo\/([\w-]+)(\/feito)?$/) ?? [];
  return id ? { id, done: !!done } : undefined;
}
/**
 * The dream the interview is about: the one in the address, or the one
 * already written that still has no path. Otherwise, a new one.
 */
function dreamToPlan(data: Workspace, route: string) {
  const id = route.split("/")[2];
  if (id && allDreams(data).some((dream) => dream.id === id)) return id;
  if (route !== "/jornada") return undefined;
  const dream = focusDream(data);
  return dream.description &&
    !dream.archived &&
    !data.goals.some((goal) => goal.dream_id === dream.id)
    ? dream.id
    : undefined;
}
/** #/novo-sonho/mural/<page>: the dream that starts from a page of the mural. */
function pageToLink(data: Workspace, route: string) {
  const [, , from, page] = route.split("/");
  if (from !== "mural" || !page) return undefined;
  if (page === "primeira") return null;
  return data.pages.some((item) => item.id === page) ? page : undefined;
}
function App({ account }: { account?: Account }) {
  const store = useWorkspace();
  const cloud = useCloudStatus();
  const [route, setRoute] = useState(currentRoute);
  // Opening the interview again always starts it from the beginning.
  const [visit, setVisit] = useState(0);
  const [link, setLink] = useState(() => stepLink());
  const compact = useCompactEditor();
  const isMural = route === "/mural";
  const compactMural = compact && isMural;
  const [menuLevel, setMenuLevel] = useState<"navigation" | "library">(
    "navigation",
  );
  const [menuChoice, setMenu] = useState<boolean | null>(null);
  const menu =
    menuChoice ?? (!compact || (!compactMural && window.innerWidth > 900));
  const requestedMenu = useCallback(() => {
    setMenuLevel("library");
    setMenu(true);
  }, []);
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const [replayTour, setReplayTour] = useState(false);
  const closeMobileSidebar = useCallback(() => {
    if (compact) setMenu(false);
  }, [compact]);
  const [age, setAge] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const appInstall = useAppInstall();
  const action = useAction();
  const backup = useBackupInfo();
  const theme = useTheme();
  useEffect(listenForTaps, []);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // An app left open in the background looks for a new version every half
    // hour and whenever it comes back to the screen, so "Atualizar" shows up.
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      };
      window.setInterval(check, 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
    },
  });
  const newVersion = useNewVersion(needRefresh);
  useEffect(() => {
    const navigate = () => {
      const next = currentRoute();
      setRoute(next);
      setLink(stepLink());
      setVisit((value) => value + 1);
      if (compact) {
        setMenu(false);
        setMenuLevel("navigation");
      }
      window.scrollTo(0, 0);
    };
    const online = () => setOffline(!navigator.onLine);
    window.addEventListener("hashchange", navigate);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, [compact]);
  // Anonymous counts: what was done here for the first time, and the returns.
  const counted = store.data;
  useEffect(() => {
    if (!metricsAvailable || !counted?.profile.age_confirmed) return;
    const tell = () => {
      if (document.hidden) return;
      const today = localDate();
      countOnce("app_abriu", "", today);
      for (const name of [
        ...milestones(counted),
        ...returns(firstDay(today), today),
        ...(readPushSettings().enabled ? ["app_lembretes"] : []),
        ...(cloudOn() ? ["app_nuvem"] : []),
      ])
        countOnce(name);
    };
    const timer = setTimeout(tell, 3000);
    document.addEventListener("visibilitychange", tell);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tell);
    };
  }, [counted]);
  // Reminders: the app was opened today, and the session times are current.
  useEffect(() => {
    if (!account) return;
    const seen = () => {
      if (!document.hidden) void markPushSeen().catch(() => {});
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [account]);
  const workspace = store.data;
  useEffect(() => {
    const worker = navigator.serviceWorker;
    // A reminder was tapped with the app open.
    const go = ({ data }: MessageEvent) => {
      if (data?.type !== "mural-open" || typeof data.url !== "string") return;
      const url = new URL(data.url, location.origin);
      if (url.origin === location.origin) location.hash = url.hash;
    };
    worker?.addEventListener("message", go);
    // Listening this way, messages only arrive after asking for them.
    worker?.startMessages();
    return () => worker?.removeEventListener("message", go);
  }, []);
  const [pushChanges, setPushChanges] = useState(0);
  useEffect(() => {
    const changed = () => setPushChanges((value) => value + 1);
    window.addEventListener(pushChanged, changed);
    return () => window.removeEventListener(pushChanged, changed);
  }, []);
  useEffect(() => {
    if (!account || !workspace) return;
    const timer = setTimeout(() => {
      void syncPushNote(workspace).catch(() => {});
      void syncPushSessions(workspace).catch(() => {});
      void syncPushGarden(workspace).catch(() => {});
    }, 2000);
    return () => clearTimeout(timer);
  }, [account, workspace, pushChanges]);
  // Cloud copy: checks the cloud first, then saves a few seconds after each
  // change, and checks again when the app comes back to the screen.
  const storeRef = useRef(store);
  useEffect(() => {
    storeRef.current = store;
  });
  useEffect(() => {
    if (!account || !workspace) return;
    const timer = setTimeout(
      () => void cloudTick(storeRef.current).catch(() => {}),
      4000,
    );
    return () => clearTimeout(timer);
  }, [account, workspace]);
  useEffect(() => {
    if (!account) return;
    const back = () => {
      if (!document.hidden)
        void checkCloudCopy(storeRef.current).catch(() => {});
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [account]);
  useEffect(() => {
    document.title = `${routes.find((item) => item.path === route)?.name || "Seu espaço"} · Mural dos Sonhos`;
    const timer = setTimeout(
      () =>
        document
          .querySelector<HTMLElement>("main h1")
          ?.focus({ preventScroll: true }),
      100,
    );
    return () => clearTimeout(timer);
  }, [route, store.data?.profile.age_confirmed]);
  if (!store.data)
    return (
      <main className="loading-screen">
        <Sparkles size={38} />
        <h1>Mural dos Sonhos</h1>
        {store.error ? (
          <p className="notice error" role="alert">
            {store.error}
          </p>
        ) : (
          <p>
            <LoaderCircle size={18} className="spin" /> Abrindo seu espaço…
          </p>
        )}
      </main>
    );
  const loaded = { ...store, data: store.data };
  const backupDue =
    backupIsDue(backup) &&
    (store.data.gallery.length > 0 || store.data.goals.length > 0);
  // The corner badge says where the work is kept: only here, or also in the
  // cloud copy (the plan, or the plan with the mural and photos).
  const photosInCloud = cloudPhotosOn();
  const badge =
    cloud.kind === "off"
      ? {
          icon: <CloudOff size={15} />,
          text: offline ? "Sem conexão" : "Salvo só neste aparelho",
          title:
            "Seus dados ficam só neste aparelho. Toque para guardar uma cópia.",
          label: `${
            offline
              ? "Sem conexão. Seus dados ficam só neste aparelho."
              : "Salvo só neste aparelho."
          } ${backupDue ? "Está na hora de guardar uma cópia" : "Guardar uma cópia"}`,
          dot: backupDue,
        }
      : cloud.kind === "conflict" || cloud.kind === "error"
        ? {
            icon: <CloudAlert size={15} />,
            text: "Conferir a nuvem",
            title:
              cloud.kind === "error"
                ? cloud.message
                : "Escolha qual versão manter.",
            label:
              "A cópia na nuvem precisa de atenção. Abrir Cópias e ajustes.",
            dot: true,
          }
        : {
            icon: <Cloud size={15} />,
            text: offline
              ? "Sem conexão"
              : cloud.kind === "saving"
                ? "Guardando na nuvem…"
                : photosInCloud
                  ? "Salvo aqui e na nuvem"
                  : "Plano na nuvem",
            title: photosInCloud
              ? "Plano, mural e fotos estão neste aparelho e na nuvem."
              : "O plano tem cópia na nuvem. O mural e as fotos ficam só neste aparelho.",
            label: `${
              offline
                ? "Sem conexão. A cópia na nuvem continua quando voltar."
                : photosInCloud
                  ? "Salvo neste aparelho e na nuvem."
                  : "Plano salvo na nuvem. Mural e fotos só neste aparelho."
            } Abrir Cópias e ajustes.`,
            dot: !photosInCloud && backupDue,
          };
  if (!store.data.profile.age_confirmed && !store.data.profile.intro_seen)
    return (
      <IntroScreen
        onFinish={() =>
          void store.mutate((data) => {
            data.profile.intro_seen = true;
          })
        }
      />
    );
  if (!store.data.profile.age_confirmed)
    return (
      <main className="age-screen">
        <div className="age-art" aria-hidden="true">
          <span>✳︎</span>
          <div>
            Um lugar para os seus <em>sonhos</em> saírem do papel.
          </div>
          <small>recorte, imagine, construa ♡</small>
        </div>
        <section>
          <span className="eyebrow">MURAL DOS SONHOS</span>
          <h1 tabIndex={-1}>Seus sonhos, um passo por dia</h1>
          <p>
            Escreva seus sonhos, monte um mural que te inspira e dê um passo
            pequeno todos os dias.
          </p>
          <p className="small muted">
            Suas fotos e seus textos ficam só neste aparelho. Para não perder
            nada, guarde uma cópia em Cópias e ajustes.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void action
                .run(() =>
                  store.mutate((data) => {
                    data.profile.age_confirmed = true;
                    data.profile.intro_seen = true;
                  }),
                )
                .then((ok) => {
                  if (ok) location.hash = "/";
                });
            }}
          >
            <label className="check-label">
              <input
                type="checkbox"
                required
                checked={age}
                onChange={(event) => setAge(event.target.checked)}
              />{" "}
              Tenho 16 anos ou mais.
            </label>
            <button disabled={!age || action.pending}>
              Começar <ChevronRight size={18} />
            </button>
            <Feedback action={action} />
          </form>
        </section>
      </main>
    );
  // With a dream already planned, the menu offers a new one.
  const planned = store.data.goals.length > 0;
  const navLink = (item: (typeof routes)[number]) => {
    const dreamLink = item.path === "/jornada";
    const name = dreamLink && planned ? "Planejar novo sonho" : item.name;
    const href = dreamLink && planned ? "#/novo-sonho" : `#${item.path}`;
    const current =
      route === item.path || (dreamLink && route === "/novo-sonho");
    return (
      <a
        href={href}
        key={item.path}
        onClick={closeMobileSidebar}
        aria-current={current ? "page" : undefined}
      >
        <item.icon size={17} /> {name}
      </a>
    );
  };
  const ungrouped = routes.filter(
    (item) => !("menu" in item) && !("group" in item),
  );
  return (
    <>
      <a
        href="#main"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>("#main")?.focus();
        }}
      >
        Pular para o conteúdo
      </a>
      <header className="book-header">
        <button
          className="text-button"
          aria-label={menu ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menu}
          aria-controls="book-sidebar"
          onClick={() => {
            setMenuLevel("navigation");
            setMenu(!menu);
          }}
        >
          <PanelLeft size={20} /> {compact && "Menu"}
        </button>
        <a href="#/" className="brand">
          <span className="brand-symbol" aria-hidden="true">
            ✳︎
          </span>{" "}
          Mural dos Sonhos
        </a>
        <a
          href="#/ajustes"
          className="book-local"
          data-cloud={cloud.kind}
          title={badge.title}
          aria-label={badge.label}
        >
          {badge.dot && <span className="backup-dot" aria-hidden="true" />}
          {badge.icon} {badge.text}
        </a>
      </header>
      <div
        className="book-shell"
        data-menu={menu}
        data-mural={isMural}
        data-compact-mural={compactMural}
        data-menu-level={menuLevel}
      >
        {menu && (!isMural || compactMural) && (
          <button
            className="book-backdrop"
            aria-label="Fechar barra lateral"
            onClick={() => setMenu(false)}
          />
        )}
        <aside
          id="book-sidebar"
          className="book-sidebar"
          hidden={!menu}
          aria-label="Menu e biblioteca"
        >
          <button
            type="button"
            className="book-sidebar-back text-button"
            onClick={() => setMenuLevel("navigation")}
          >
            <ArrowLeft size={17} /> Voltar à navegação
          </button>
          <details
            className="book-nav-group"
            open={compactMural || window.innerWidth > 900 || !isMural}
          >
            <summary>Ir para outra parte do app</summary>
            <nav aria-label="Navegação principal">
              {navLink(ungrouped[0])}
              {menuGroups.map((group) => (
                <div
                  className="book-nav-section"
                  role="group"
                  aria-labelledby={`nav-${group}`}
                  key={group}
                >
                  <p className="book-nav-heading" id={`nav-${group}`}>
                    {group}
                  </p>
                  {routes
                    .filter((item) => "group" in item && item.group === group)
                    .map(navLink)}
                </div>
              ))}
              {ungrouped.slice(1).map(navLink)}
            </nav>
          </details>
          <button
            className="text-button book-tour-link"
            onClick={() => setReplayTour(true)}
          >
            <Sparkles size={16} /> Como funciona o Mural dos Sonhos
          </button>
          {account && (
            <button
              className="text-button book-tour-link"
              onClick={account.open}
              title={account.email}
            >
              <UserRound size={16} /> Minha conta
            </button>
          )}
          <div ref={setSidebar} className="book-library" />
        </aside>
        <main
          className={isMural ? "book-main book-main-editor" : "book-main"}
          id="main"
          tabIndex={-1}
        >
          {store.error && (
            <p className="notice error" role="alert">
              {store.error}
            </p>
          )}
          {route === "/" && account?.trialUntil && (
            <p className="trial-bar">
              <span>
                Seu teste grátis vai até{" "}
                {new Date(account.trialUntil).toLocaleString("pt-BR", {
                  weekday: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                .
              </span>
              {buyUrl && (
                <a href={buyUrl} target="_blank" rel="noopener">
                  Garantir 1 ano
                </a>
              )}
            </p>
          )}
          {isMural ? (
            <Book
              store={loaded}
              compact={compactMural}
              sidebar={sidebar}
              closeMobileSidebar={closeMobileSidebar}
              openMenu={requestedMenu}
              rememberMenu={() => setMenu(menu)}
              editorVisible={!replayTour}
            />
          ) : route === "/" ? (
            <Today
              store={loaded}
              showIntro={() => setReplayTour(true)}
              link={link}
            />
          ) : route === "/plano" || route.startsWith("/plano/") ? (
            <Plan
              key={route}
              store={loaded}
              viewDream={route.split("/")[3] || undefined}
            />
          ) : /^\/(jornada|novo-sonho|montar-plano)(\/|$)/.test(route) ? (
            <NewDream
              key={`${route}:${visit}`}
              store={loaded}
              dreamId={dreamToPlan(loaded.data, route)}
              forPage={pageToLink(loaded.data, route)}
              byHand={route.startsWith("/montar-plano")}
            />
          ) : route === "/revisao" ? (
            <Review store={loaded} />
          ) : route === "/jardim" ? (
            <Garden store={loaded} />
          ) : route === "/jardim/previa" && gardenPreviewEnabled ? (
            <GardenPreview />
          ) : route === "/diario" ? (
            <Diary store={loaded} />
          ) : route === "/historico" ? (
            <History store={loaded} />
          ) : route === "/prompts" ? (
            <Prompts store={loaded} />
          ) : route === "/contato" ? (
            <SendFeedback email={account?.email} />
          ) : route === "/ajustes" ? (
            <Settings
              store={loaded}
              appInstall={appInstall}
              account={account}
              theme={theme}
            />
          ) : (
            <section className="empty-state">
              <h1 tabIndex={-1}>Esta página não existe.</h1>
              <a href="#/">Voltar ao início</a>
            </section>
          )}
        </main>
      </div>
      {replayTour && <IntroModal onClose={() => setReplayTour(false)} />}
      {!isMural && !replayTour && <GardenCelebration store={loaded} />}
      {needRefresh && (
        <aside className="pwa-toast" role="status">
          <p>
            {!newVersion
              ? "Tem uma versão nova."
              : newVersion === __APP_VERSION__
                ? `Tem uma atualização da versão ${newVersion}.`
                : `A versão ${newVersion} chegou.`}{" "}
            Salve o que está escrevendo antes de atualizar.
          </p>
          <button onClick={() => void applyUpdate(updateServiceWorker)}>
            Atualizar
          </button>
          <button
            className="icon-button"
            aria-label="Fechar aviso"
            onClick={() => setNeedRefresh(false)}
          >
            <X size={17} />
          </button>
        </aside>
      )}
    </>
  );
}
export default App;
