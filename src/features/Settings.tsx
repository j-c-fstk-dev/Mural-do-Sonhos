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

const themeOptions: { value: ThemeChoice; label: string; hint: string }[] = [
  { value: "auto", label: "Automático", hint: "Segue o tema do aparelho." },
  { value: "light", label: "Claro", hint: "Fundo creme e lilás." },
  {
    value: "dark",
    label: "Escuro",
    hint: "Tons de ameixa, mais suave à noite.",
  },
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
  const input = useRef<HTMLInputElement>(null);
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then(setEstimate)
      .catch(() => {});
  }, [store.data]);
  const backup = useBackupInfo();
  const [canShare] = useState(canShareBackup);
  return (
    <>
      <PageTitle eyebrow="SEUS ARQUIVOS" title="Cópias e ajustes">
        Seu mural fica só neste aparelho. Guarde uma cópia de vez em quando para
        não perder nada e para abrir o mural em outro aparelho.
      </PageTitle>
      <div className="settings-grid">
        {account && <AccountCard account={account} />}
        {account && cloudAvailable && <CloudCopy store={store} />}
        {account && pushConfigured && <Reminders />}
        <section className="surface">
          <HardDrive size={25} />
          <h2>Guardar uma cópia</h2>
          <p>
            A cópia é um arquivo com suas páginas, fotos, metas e anotações. Com
            ela, você abre o mural em outro aparelho ou recupera tudo se os
            dados do navegador forem apagados.
          </p>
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
          <p className="small muted">
            Dica: guarde a cópia no Google Drive, no iCloud ou no seu e-mail.
            Assim você não perde nada se trocar de aparelho. Qualquer pessoa com
            o arquivo pode abrir a cópia, então guarde em um lugar só seu.
          </p>
          {estimate?.usage !== undefined && (
            <p className="small muted">
              Espaço usado pelo app: {formatBytes(estimate.usage)}
              {estimate.quota
                ? ` de ${formatBytes(estimate.quota)} disponíveis`
                : ""}
              .
            </p>
          )}
          <p className="small muted">
            Se você limpar os dados do navegador, o mural pode ser apagado. Você
            pode pedir ao navegador para evitar isso.
          </p>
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
        </section>
        <section className="surface">
          <Upload size={25} />
          <h2>Abrir uma cópia antiga</h2>
          <p>
            Escolha uma cópia que você guardou. Ela vai substituir tudo que está
            salvo neste aparelho.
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
              void action.run(async () => {
                const result = await readBackup(file);
                if (
                  !confirm(
                    "Abrir esta cópia e trocar tudo que está salvo aqui? Você pode baixar uma cópia dos dados atuais antes de continuar.",
                  )
                )
                  return;
                await store.replace(result.workspace, result.assets);
              }, "Cópia aberta. Seu mural está pronto.");
            }}
          />
        </section>
        <section className="surface">
          <Palette size={25} />
          <h2>Aparência</h2>
          <p>
            Escolha as cores do app. A folha do mural continua clara, do jeito
            que vai ficar na imagem.
          </p>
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
                  <small>{option.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
        </section>
        <InstallApp {...appInstall} />
        <section className="surface danger-zone">
          <Trash2 size={25} />
          <h2>Apagar tudo deste aparelho</h2>
          <p>
            Isso apaga as páginas, fotos, metas e anotações. Guarde uma cópia se
            quiser abrir o mural de novo.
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
        </section>
      </div>
      <Feedback action={action} />
      <section className="surface">
        <h2>Sobre o app</h2>
        <p>
          Para pessoas a partir de 16 anos. O app não pede senha. Quem usa o
          mesmo perfil do navegador pode ver o que você fez.
        </p>
        <p>
          Suas fotos ficam no aparelho. O app não tem anúncios. O serviço que
          mantém o site no ar pode registrar visitas.
        </p>
        <p className="small muted">Versão {__APP_VERSION__}</p>
      </section>
    </>
  );
}

function AccountCard({ account }: { account: Account }) {
  const action = useAction();
  return (
    <section className="surface" aria-labelledby="account-card-title">
      <h2 id="account-card-title">Minha conta</h2>
      <p>
        Você entrou como <strong>{account.email || "sua conta"}</strong>.
      </p>
      <p className="small muted">
        Para entrar com outro e-mail, saia da conta. Seus murais, metas e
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
    </section>
  );
}
