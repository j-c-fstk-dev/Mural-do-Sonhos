import { playSound, setSounds, soundsOn } from "../data/sounds";
import { cloudPhotosOn } from "../data/cloud";
import { useAction } from "../data/useAction";
import { useEffect, useRef, useState } from "react";
import {
  Download,
  HardDrive,
  LogOut,
  Palette,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  canShareBackup,
  exportBackup,
  readBackup,
  shareBackup,
} from "../data/media";
import {
  backupIsDue,
  backupReminderDays,
  formatBackupDate,
  formatBytes,
  useBackupInfo,
  whereToFind,
} from "../data/backupInfo";
import { Feedback, PageTitle, type ScreenProps } from "../components/ui";
import type { useAppInstall } from "../pwa";
import { InstallApp } from "./InstallApp";
import type { ThemeChoice, useTheme } from "../data/theme";
import type { Account } from "./AccountGate";
import { Reminders } from "./Reminders";
import { CloudCopy } from "./CloudCopy";
import { cloudAvailable } from "../data/cloud";
import { pushConfigured } from "../data/push";
import { metricsAvailable, metricsOn, setMetricsOn } from "../data/metrics";

const themeOptions: { value: ThemeChoice; label: string }[] = [
  { value: "auto", label: "Automático" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
];
export function Settings({
  store,
  appInstall,
  account,
  theme: [themeChoice, chooseTheme],
}: ScreenProps & {
  appInstall: ReturnType<typeof useAppInstall>;
  account?: Account;
  theme: ReturnType<typeof useTheme>;
}) {
  const action = useAction();
  const [sounds, setSoundsState] = useState(soundsOn);
  const input = useRef<HTMLInputElement>(null);
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then(setEstimate)
      .catch(() => {});
  }, [store.data]);
  const backup = useBackupInfo();
  const [counting, setCounting] = useState(metricsOn);
  const [canShare] = useState(canShareBackup);
  return (
    <>
      <PageTitle eyebrow="SEUS ARQUIVOS" title="Cópias e ajustes">
        {cloudPhotosOn()
          ? "Tudo fica neste aparelho e também na sua cópia na nuvem."
          : "O mural e as fotos ficam só neste aparelho. Guarde uma cópia de vez em quando."}
      </PageTitle>
      <div className="settings-grid">
        {account && <AccountCard account={account} />}
        {account && cloudAvailable && <CloudCopy store={store} />}
        {account && pushConfigured && <Reminders />}
        <details className="surface fold settings-fold">
          <summary>
            <HardDrive size={20} aria-hidden="true" />
            <h2>Guardar uma cópia</h2>
            {backupIsDue(backup) && (
              <span className="settings-due">Hora de uma cópia nova</span>
            )}
          </summary>
          <p>Um arquivo com suas páginas, fotos, etapas e anotações.</p>
          <div
            className={`backup-last ${backupIsDue(backup) ? "due" : ""}`}
            role="status"
          >
            {backup ? (
              <>
                <strong>Última cópia: {formatBackupDate(backup.at)}</strong>
                <span>
                  {backup.name} · {formatBytes(backup.size)}
                </span>
                <span>{whereToFind(backup)}</span>
                {backupIsDue(backup) && (
                  <span>
                    Já faz mais de {backupReminderDays} dias. Que tal guardar
                    uma cópia nova?
                  </span>
                )}
              </>
            ) : (
              <strong>Você ainda não guardou nenhuma cópia.</strong>
            )}
          </div>
          <div className="inline-actions">
            <button
              disabled={action.pending}
              onClick={() =>
                void action.run(
                  () => exportBackup(store.data, store.repository),
                  "Sua cópia foi baixada.",
                )
              }
            >
              <Download size={17} /> Baixar cópia
            </button>
            {canShare && (
              <button
                className="secondary"
                disabled={action.pending}
                onClick={() =>
                  void action.run(
                    () => shareBackup(store.data, store.repository),
                    (sent) => (sent ? "Sua cópia foi enviada." : ""),
                  )
                }
              >
                <Share2 size={17} /> Enviar cópia para…
              </button>
            )}
          </div>
          <details className="fold-link">
            <summary>Onde guardar a cópia?</summary>
            <p className="small muted">
              No Google Drive, no iCloud ou no seu e-mail. Quem tiver o arquivo
              consegue abrir, então guarde num lugar só seu.
            </p>
          </details>
        </details>
        <details className="surface fold settings-fold">
          <summary>
            <Palette size={20} aria-hidden="true" />
            <h2>Aparência e sons</h2>
          </summary>
          <fieldset className="theme-options">
            <legend className="sr-only">Tema</legend>
            {themeOptions.map((option) => (
              <label key={option.value}>
                <input
                  type="radio"
                  name="theme"
                  value={option.value}
                  checked={themeChoice === option.value}
                  onChange={() => chooseTheme(option.value)}
                />
                <span>
                  <strong>{option.label}</strong>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="check-label settings-sounds">
            <input
              type="checkbox"
              checked={sounds}
              onChange={(event) => {
                setSounds(event.target.checked);
                setSoundsState(event.target.checked);
                if (event.target.checked) playSound("step");
              }}
            />{" "}
            Tocar sons quando eu conquistar algo ou cuidar do jardim
          </label>
        </details>
        <InstallApp {...appInstall} />
        <details className="surface fold settings-more">
          <summary>
            <h2>Outras opções</h2>
          </summary>
          <h3>Abrir uma cópia antiga</h3>
          <p className="small muted">
            Ela substitui tudo que está salvo neste aparelho.
          </p>
          <button
            className="secondary"
            disabled={action.pending}
            onClick={() => input.current?.click()}
          >
            <Upload size={17} /> Escolher arquivo
          </button>
          <input
            ref={input}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            aria-label="Arquivo da cópia"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void action.run(
                async () => {
                  const result = await readBackup(file);
                  if (
                    !confirm(
                      "Abrir esta cópia e trocar tudo que está salvo aqui? Você pode baixar uma cópia dos dados atuais antes de continuar.",
                    )
                  )
                    return false;
                  await store.replace(result.workspace, result.assets);
                  return true;
                },
                (opened) =>
                  // Cancelled: nothing changed, so nothing to announce.
                  opened ? "Cópia aberta. Seu mural está pronto." : "",
              );
            }}
          />
          <h3>Espaço no aparelho</h3>
          {estimate?.usage !== undefined && (
            <p className="small muted">
              O app usa {formatBytes(estimate.usage)}
              {estimate.quota
                ? ` de ${formatBytes(estimate.quota)} disponíveis`
                : ""}
              . Se você limpar os dados do navegador, o mural pode ser apagado.
            </p>
          )}
          <button
            className="text-button"
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                if (!navigator.storage?.persist)
                  throw new Error(
                    "Seu navegador não tem essa opção. Guarde uma cópia para não perder nada.",
                  );
                const granted = await navigator.storage.persist();
                if (!granted)
                  throw new Error(
                    "O navegador não aceitou o pedido. Guarde uma cópia para não perder nada.",
                  );
              }, "Pronto. O navegador vai evitar apagar seus dados.")
            }
          >
            Pedir ao navegador para não apagar meus dados
          </button>
          <div className="danger-zone">
            <h3>Apagar tudo deste aparelho</h3>
            <p className="small muted">
              Apaga páginas, fotos, etapas e anotações. Guarde uma cópia antes.
            </p>
            <button
              className="danger"
              disabled={action.pending}
              onClick={() => {
                if (!confirm("Apagar tudo que você guardou neste aparelho?"))
                  return;
                void action
                  .run(() => store.clear())
                  .then((ok) => {
                    if (ok) location.hash = "/";
                  });
              }}
            >
              <Trash2 size={17} /> Apagar todos os dados
            </button>
          </div>
        </details>
      </div>
      <Feedback action={action} />
      <details className="surface fold">
        <summary>
          <h2>Sobre o app</h2>
        </summary>
        <p>
          Para pessoas a partir de 16 anos. O app não pede senha. Quem usa o
          mesmo perfil do navegador pode ver o que você fez.
        </p>
        <p>
          Suas fotos ficam no aparelho e só vão para a nuvem se você escolher. O
          app não tem anúncios. O serviço que mantém o site no ar pode registrar
          visitas.
        </p>
        {metricsAvailable && (
          <label className="check-label">
            <input
              type="checkbox"
              checked={counting}
              onChange={(event) => {
                setMetricsOn(event.target.checked);
                setCounting(event.target.checked);
              }}
            />{" "}
            Ajudar a melhorar o app com contagens anônimas. Conta só o uso, como
            “montou um mural”, sem dizer quem foi nem o que você escreveu.
          </label>
        )}
        <p>
          <a href="/termos/" target="_blank" rel="noopener">
            Termos de uso
          </a>{" "}
          ·{" "}
          <a href="/privacidade/" target="_blank" rel="noopener">
            Política de privacidade
          </a>
        </p>
        <p className="small muted">Versão {__APP_VERSION__}</p>
      </details>
    </>
  );
}

function AccountCard({ account }: { account: Account }) {
  const action = useAction();
  return (
    <details className="surface fold settings-fold">
      <summary>
        <h2 id="account-card-title">Minha conta</h2>
      </summary>
      <p>
        Você entrou como <strong>{account.email || "sua conta"}</strong>.
      </p>
      <p className="small muted">
        Para entrar com outro e-mail, saia da conta. Seus murais, sonhos e
        anotações continuam salvos neste aparelho.
      </p>
      <Feedback action={action} />
      <div className="inline-actions">
        <button className="secondary" onClick={account.open}>
          Ver minha assinatura
        </button>
        <button
          className="text-button"
          disabled={action.pending}
          onClick={() => {
            if (
              !window.confirm(
                "Sair da conta? Seus murais continuam salvos neste aparelho.",
              )
            )
              return;
            void action.run(() =>
              account.signOut().catch(() => {
                throw new Error(
                  "Não foi possível sair da conta. Tente novamente.",
                );
              }),
            );
          }}
        >
          <LogOut size={16} aria-hidden="true" /> Sair da conta
        </button>
      </div>
    </details>
  );
}
