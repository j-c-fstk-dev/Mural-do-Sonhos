import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import {
  buyUrl,
  grantIsValid,
  parseAccess,
  readGrant,
  saveGrant,
  trialIsOver,
  type Grant,
} from "../data/access";
import { renderFreeMural } from "../data/freeBoard";
import { renderMural } from "../components/muralPicture";
import { download, exportBackup } from "../data/media";
import { localRepository } from "../data/repository";
import { readPushSettings, stopPush } from "../data/push";
import { turnOffCloud } from "../data/cloud";
import { askedTrial, forgetTrialLink, insideAnotherApp } from "../data/trial";
import "./AccountGate.css";

/** The day on top of the terms page (/termos/). */
const TERMS = "2027-01-01";

/** The signed-in account, for the app's menu and settings. */
export type Account = {
  email: string;
  /** When the free trial ends, while in one. */
  trialUntil?: number;
  open: () => void;
  /** Signs out on this device. Throws when it cannot. */
  signOut: () => Promise<void>;
};

export function AccountGate({
  client,
  children,
}: {
  client: SupabaseClient;
  children: (account: Account) => ReactNode;
}) {
  const [session, setSession] = useState<Session | null | undefined>();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  /** Agreed to tips and news by e-mail; never checked beforehand. */
  const [wantsNews, setWantsNews] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [grant, setGrant] = useState<Grant | null>(null);
  const [checked, setChecked] = useState(false);
  const [trial, setTrial] = useState<"" | "over" | "used" | "closed">("");
  const [unreachable, setUnreachable] = useState(false);
  const [account, setAccount] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(Date.now);
  const requestPending = useRef(false);
  const userId = session?.user.id;

  useEffect(() => {
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_OUT") {
        saveGrant(null);
        setGrant(null);
      }
      setSession(next);
    });
    return () => subscription.unsubscribe();
  }, [client]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    let request: AbortController | undefined;
    let trialAsked = false;
    function restoreOfflineGrant() {
      const saved = readGrant();
      setGrant(grantIsValid(saved, userId!) ? saved : null);
      setUnreachable(true);
    }
    async function check() {
      if (!live || request) return;
      const active = new AbortController();
      request = active;
      const startedAt = Date.now();
      const timeout = window.setTimeout(() => active.abort(), 8000);
      try {
        if (!navigator.onLine) {
          restoreOfflineGrant();
          return;
        }
        const ask = () => client.rpc("mural_access").abortSignal(active.signal);
        let result = await ask();
        if (!live) return;
        if (result.status === 0 || result.status >= 500) {
          restoreOfflineGrant();
          return;
        }
        if (result.error) throw result.error;
        let next = parseAccess(result.data, userId!, startedAt);
        const path = askedTrial();
        if (next) forgetTrialLink();
        else if (trialIsOver(result.data)) setTrial("over");
        else if (path !== null && !trialAsked) {
          trialAsked = true;
          const started = await client
            .rpc("mural_start_trial", { p_path: path })
            .abortSignal(active.signal);
          if (!live) return;
          if (started.data === "ok") {
            result = await ask();
            if (!live) return;
            if (result.error) throw result.error;
            next = parseAccess(result.data, userId!, startedAt);
            if (next) forgetTrialLink();
          } else setTrial(started.data === "used" ? "used" : "closed");
        }
        saveGrant(next);
        setGrant(next);
        setUnreachable(false);
      } catch {
        if (!live) return;
        if (active.signal.aborted) restoreOfflineGrant();
        else {
          saveGrant(null);
          setGrant(null);
          setUnreachable(true);
        }
      } finally {
        clearTimeout(timeout);
        request = undefined;
        if (live) {
          setNow(Date.now());
          setChecked(true);
        }
      }
    }
    function onVisible() {
      if (!document.hidden) {
        setNow(Date.now());
        void check();
      }
    }
    void check();
    const timer = window.setInterval(check, 60_000);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      request?.abort();
      clearInterval(timer);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [client, userId, refresh]);

  useEffect(() => {
    if (!grant) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, grant.deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [grant]);

  async function run(work: () => Promise<void>, message: string) {
    if (requestPending.current) return;
    requestPending.current = true;
    setPending(true);
    setError("");
    try {
      await work();
    } catch {
      setError(message);
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  }

  function send(address: string) {
    void run(async () => {
      const { error: failure } = await client.auth.signInWithOtp({
        email: address,
        options: { shouldCreateUser: true },
      });
      if (failure) throw failure;
      setCode("");
      setSentTo(address);
    }, "Não foi possível enviar o código. Confira o e-mail e aguarde um minuto antes de tentar novamente.");
  }

  async function signOut() {
    // Reminders belong to this account: stop them on this browser first.
    if (readPushSettings().enabled) await stopPush(true).catch(() => {});
    // The cloud copy stays in the account; this browser stops saving to it.
    await turnOffCloud();
    const { error: failure } = await client.auth.signOut({ scope: "local" });
    if (failure) throw failure;
    setAccount(false);
    setChecked(false);
    setSentTo("");
    setCode("");
    setEmail("");
  }

  const canEdit = !!userId && grantIsValid(grant, userId, now);
  if (canEdit && !account)
    return children({
      email: session?.user.email ?? "",
      trialUntil: grant?.trialUntil,
      open: () => setAccount(true),
      signOut,
    });

  // Just opened or signed in: no account screen flashes before the app.
  if (session === undefined || (session && !checked && !account))
    return (
      <main className="loading-screen">
        <p role="status">Abrindo o seu mural…</p>
      </main>
    );

  const trying = !session && askedTrial() !== null;
  const noAccess = checked && !canEdit && !unreachable && !grant;
  return (
    <main className="account-screen">
      <section className="account-card" aria-labelledby="account-title">
        <p className="eyebrow">Mural dos Sonhos</p>
        <h1 id="account-title">
          {session
            ? "Minha conta"
            : trying
              ? "Testar 3 dias grátis"
              : "Entrar no Mural"}
        </h1>
        {!session ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!sentTo) {
                send(email.trim().toLowerCase());
                return;
              }
              void run(async () => {
                const { error: failure } = await client.auth.verifyOtp({
                  email: sentTo,
                  token: code.trim(),
                  type: "email",
                });
                if (failure) throw failure;
                setCode("");
                // Only now the address is known to be theirs.
                await Promise.all([
                  client.rpc("mural_accept_terms", { p_version: TERMS }),
                  // Unchecked, an earlier choice stays as it was.
                  wantsNews && client.rpc("mural_set_news", { p_wants: true }),
                ]);
              }, "Código inválido ou vencido. Confira o e-mail e tente de novo.");
            }}
          >
            {!sentTo ? (
              <>
                {trying && insideAnotherApp && (
                  <p className="account-other-app">
                    Você está no navegador de outro app. Para não perder o que
                    criar, toque no menu (⋯) e em “Abrir no navegador” antes de
                    começar.
                  </p>
                )}
                <p>
                  {trying
                    ? "Digite seu e-mail para receber um código e começar. Sem cartão e sem cobrança no fim."
                    : "Digite seu e-mail para receber um código de entrada."}
                  {!trying &&
                    buyUrl &&
                    " Se você comprou o acesso, use o mesmo e-mail da compra."}
                </p>
                <label>
                  E-mail{" "}
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </label>
                <label className="account-news">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(event) => setAgreed(event.target.checked)}
                    required
                  />
                  <span>
                    Li e concordo com os{" "}
                    <a href="/termos/" target="_blank" rel="noopener">
                      Termos de uso
                    </a>{" "}
                    e a{" "}
                    <a href="/privacidade/" target="_blank" rel="noopener">
                      Política de privacidade
                    </a>
                  </span>
                </label>
                <label className="account-news">
                  <input
                    type="checkbox"
                    checked={wantsNews}
                    onChange={(event) => setWantsNews(event.target.checked)}
                  />
                  <span>
                    Quero receber dicas e novidades por e-mail (opcional)
                  </span>
                </label>
              </>
            ) : (
              <>
                <p>
                  Procure o código enviado para <strong>{sentTo}</strong>.
                </p>
                <label>
                  Código por e-mail{" "}
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6,8}"
                    maxLength={8}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    required
                  />
                </label>
              </>
            )}
            <button disabled={pending}>
              {sentTo ? "Entrar" : "Enviar código"}
            </button>
            {!sentTo && buyUrl && (
              <a className="text-button" href={buyUrl}>
                {trying
                  ? "Prefiro garantir 1 ano"
                  : "Ainda não tem acesso? Comprar"}
              </a>
            )}
            {sentTo && (
              <>
                <button
                  className="text-button"
                  type="button"
                  disabled={pending}
                  onClick={() => send(sentTo)}
                >
                  Reenviar código
                </button>
                <button
                  className="text-button"
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setSentTo("");
                    setCode("");
                    setError("");
                  }}
                >
                  Trocar e-mail
                </button>
              </>
            )}
          </form>
        ) : (
          <>
            <p>{session.user.email}</p>
            <p role="status">
              {canEdit
                ? `Edição liberada até ${new Date(grant!.validUntil).toLocaleString("pt-BR")}.${unreachable ? " Você está usando a autorização offline." : ""}`
                : !checked
                  ? "Conferindo seu acesso…"
                  : unreachable || grant
                    ? "Conecte-se à internet para confirmar seu acesso e voltar a editar."
                    : trial === "over"
                      ? "Seu teste de 3 dias terminou, e o que você criou continua guardado neste navegador. Garanta 1 ano com este mesmo e-mail para continuar de onde parou."
                      : trial === "used"
                        ? "Este e-mail já usou o teste grátis ou já teve acesso ao Mural."
                        : trial === "closed"
                          ? "Os testes grátis estão fechados agora. Tente de novo amanhã."
                          : "Sua conta está sem acesso à edição. Você pode baixar uma cópia dos murais deste navegador."}
            </p>
            {noAccess && buyUrl && (
              <p className="small muted">
                Já comprou? O acesso vem para o mesmo e-mail da compra e pode
                levar alguns minutos. Depois, toque em “Verificar acesso”.
              </p>
            )}
            <News client={client} />
            <div className="account-actions">
              {noAccess && buyUrl && (
                <a className="button" href={buyUrl}>
                  {trial ? "Garantir 1 ano por R$ 47" : "Comprar acesso"}
                </a>
              )}
              {canEdit && (
                <button onClick={() => setAccount(false)}>
                  Voltar ao mural
                </button>
              )}
              <button
                className="text-button"
                onClick={() => setRefresh((value) => value + 1)}
              >
                Verificar acesso
              </button>
              <button
                className="text-button"
                disabled={pending}
                onClick={() =>
                  void run(
                    signOut,
                    "Não foi possível sair da conta. Tente novamente.",
                  )
                }
              >
                Sair da conta
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        <details>
          <summary>Meus murais neste navegador</summary>
          <LocalCopies />
        </details>
      </section>
    </main>
  );
}

/** Tips and news by e-mail: can be turned on or off at any time. */
function News({ client }: { client: SupabaseClient }) {
  const [wants, setWants] = useState<boolean>();
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    client.rpc("mural_news").then(({ data }) => {
      if (live && typeof data === "boolean") setWants(data);
    });
    return () => {
      live = false;
    };
  }, [client]);
  if (wants === undefined) return null;
  return (
    <>
      <label className="account-news">
        <input
          type="checkbox"
          checked={wants}
          disabled={saving}
          onChange={async (event) => {
            const next = event.target.checked;
            setSaving(true);
            const { data } = await client.rpc("mural_set_news", {
              p_wants: next,
            });
            setSaving(false);
            setError(data !== true);
            if (data === true) setWants(next);
          }}
        />
        <span>Receber dicas e novidades por e-mail</span>
      </label>
      {error && <p role="alert">Não foi possível salvar. Tente novamente.</p>}
    </>
  );
}

function LocalCopies() {
  const [pages, setPages] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    void localRepository
      .load()
      .then((data) => {
        if (live)
          setPages(
            [data.paper, ...data.pages.map((page) => page.paper)].map(
              (paper, position) => paper.title || `Página ${position + 1}`,
            ),
          );
      })
      .catch(() => {
        if (live) setError("Não foi possível abrir os murais deste navegador.");
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function save(mode: "backup" | "png" | "preview") {
    setBusy(true);
    setError("");
    try {
      const data = await localRepository.load();
      if (mode === "backup") await exportBackup(data, localRepository);
      else {
        const page = data.pages[index - 1];
        const selected = page
          ? {
              ...data,
              ...page,
              profile: { ...data.profile, template: page.template },
            }
          : data;
        const image = await (
          selected.profile.template === "free" ? renderFreeMural : renderMural
        )(selected, localRepository);
        if (mode === "preview") setPreviewUrl(URL.createObjectURL(image));
        else download(image, "meu-mural-dos-sonhos.png");
      }
    } catch {
      setError("Não foi possível baixar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account-copies">
      <p className="small muted">
        Os arquivos ficam neste navegador. Quem usa este mesmo perfil do
        navegador também pode acessá-los.
      </p>
      <label>
        Página para baixar{" "}
        <select
          value={index}
          disabled={busy}
          onChange={(event) => {
            setIndex(Number(event.target.value));
            setPreviewUrl("");
          }}
        >
          {pages.map((title, position) => (
            <option key={position} value={position}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <button
        className="text-button"
        disabled={busy || !pages.length}
        onClick={() => void save("preview")}
      >
        Ver página
      </button>
      {previewUrl && (
        <img className="account-preview" src={previewUrl} alt={pages[index]} />
      )}
      <button
        className="text-button"
        disabled={busy || !pages.length}
        onClick={() => void save("png")}
      >
        Baixar página em PNG
      </button>
      <button
        className="text-button"
        disabled={busy || !pages.length}
        onClick={() => void save("backup")}
      >
        Baixar cópia completa
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
