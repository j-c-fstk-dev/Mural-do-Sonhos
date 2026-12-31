import { Bell, BellOff } from "lucide-react";
import { useState } from "react";
import { Feedback } from "../components/ui";
import {
  pushSupport,
  readPushSettings,
  savePush,
  sendTestPush,
  stopPush,
} from "../data/push";
import { useAction } from "../data/useAction";

/** Settings card: daily reminders and the warning before sessions. */
export function Reminders() {
  const [settings, setSettings] = useState(readPushSettings);
  const [first, setFirst] = useState(settings.times[0] ?? "19:00");
  const [second, setSecond] = useState(settings.times[1] ?? "");
  const [sessions, setSessions] = useState(settings.sessions);
  const [garden, setGarden] = useState(settings.garden !== false);
  const [steps, setSteps] = useState(settings.steps !== false);
  const action = useAction();
  const support = pushSupport();
  const blocked =
    support === "ok" &&
    Notification.permission === "denied" &&
    !settings.enabled;
  const times = [first, second].filter(Boolean);

  return (
    <details className="surface fold settings-fold">
      <summary>
        <Bell size={20} aria-hidden="true" />
        <h2 id="reminders-title">Lembretes</h2>
      </summary>
      <p>
        Um lembrete por dia: o passo de hoje, uma sessão ou o seu jardim. Se
        você ficar mais de uma semana sem abrir o app, ele fica mais espaçado.
      </p>
      {support === "ios-install" ? (
        <p className="notice">
          No iPhone e no iPad, os lembretes só funcionam com o app na Tela de
          Início. Instale o app (veja como em "Instalar o app") e abra por lá
          para ativar.
        </p>
      ) : support === "unsupported" ? (
        <p className="notice">Este navegador não recebe notificações.</p>
      ) : blocked ? (
        <p className="notice">
          As notificações estão bloqueadas para este site. Libere nas
          configurações do navegador e volte aqui.
        </p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void action.run(
              async () => {
                await savePush({ times, sessions, garden, steps });
                setSettings(readPushSettings());
              },
              settings.enabled ? "Lembretes salvos." : "Lembretes ativados. ✦",
            );
          }}
        >
          <label>
            Horário do lembrete
            <input
              type="time"
              required
              value={first}
              onChange={(event) => setFirst(event.target.value)}
            />
          </label>
          <label>
            Segundo lembrete, se o dia ainda estiver sem nada feito (opcional)
            <input
              type="time"
              value={second}
              onChange={(event) => setSecond(event.target.value)}
            />
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={sessions}
              onChange={(event) => setSessions(event.target.checked)}
            />{" "}
            Avisar 15 minutos antes das sessões que têm horário
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={garden}
              onChange={(event) => setGarden(event.target.checked)}
            />{" "}
            Avisar quando minha planta estiver com sede
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={steps}
              onChange={(event) => setSteps(event.target.checked)}
            />{" "}
            Mostrar o nome do passo no aviso
          </label>
          <p className="small muted">
            O nome do passo pode aparecer na tela bloqueada. Quem escreve o
            aviso é este aparelho: o servidor guarda só os horários, o dia em
            que você abriu o app e o último dia em que cuidou da planta. Seus
            passos e anotações não são enviados para os lembretes.
          </p>
          <Feedback action={action} />
          <div className="inline-actions">
            <button disabled={action.pending || !first}>
              {settings.enabled ? "Salvar lembretes" : "Ativar lembretes"}
            </button>
            {settings.enabled && (
              <>
                <button
                  type="button"
                  className="secondary"
                  disabled={action.pending}
                  onClick={() =>
                    void action.run(
                      sendTestPush,
                      "Teste enviado. A notificação deve chegar em instantes.",
                    )
                  }
                >
                  Enviar um teste
                </button>
                <button
                  type="button"
                  className="text-button"
                  disabled={action.pending}
                  onClick={() =>
                    void action.run(async () => {
                      await stopPush();
                      setSettings(readPushSettings());
                    }, "Lembretes desativados neste aparelho.")
                  }
                >
                  <BellOff size={16} aria-hidden="true" /> Desativar
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </details>
  );
}
