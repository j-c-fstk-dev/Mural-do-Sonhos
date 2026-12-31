import { Bell } from "lucide-react";
import { useState } from "react";
import { Feedback } from "../components/ui";
import {
  dismissPushInvite,
  pushSupport,
  readPushSettings,
  savePush,
  wantsPushInvite,
} from "../data/push";
import { useAction } from "../data/useAction";

/**
 * One tap to turn reminders on, where the person already is. The browser
 * only asks for permission after a tap, so they cannot start on by themselves.
 */
export function ReminderInvite() {
  const [shown, setShown] = useState(wantsPushInvite);
  const [on, setOn] = useState(false);
  const action = useAction();
  if (!shown) return null;
  const install = pushSupport() === "ios-install";
  const time = readPushSettings().times[0] ?? "19:00";
  return (
    <section className="surface reminder-invite">
      <Bell size={24} aria-hidden="true" />
      <div>
        <h2>{on ? "Combinado!" : "Quer que eu te lembre?"}</h2>
        <p>
          {on
            ? `Todo dia às ${time}. Para mudar o horário, abra Lembretes em Cópias e ajustes.`
            : install
              ? "Um aviso por dia, para o sonho não ficar para depois. No iPhone, ele só chega com o app na Tela de Início."
              : `Um aviso por dia, às ${time}, com o passo de hoje ou o seu jardim.`}
        </p>
        <Feedback action={action} />
        {!on && (
          <div className="inline-actions">
            {install ? (
              <a href="#/ajustes" className="button">
                Ver como instalar
              </a>
            ) : (
              <button
                type="button"
                disabled={action.pending}
                onClick={() =>
                  void action
                    .run(() => savePush(readPushSettings()))
                    .then((ok) => {
                      if (ok) setOn(true);
                    })
                }
              >
                Sim, me lembre
              </button>
            )}
            <button
              type="button"
              className="text-button"
              disabled={action.pending}
              onClick={() => {
                dismissPushInvite();
                setShown(false);
              }}
            >
              Agora não
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
