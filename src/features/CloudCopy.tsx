import { Cloud, CloudOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Feedback, type ScreenProps } from "../components/ui";
import {
  deleteCloudCopy,
  fetchCloudCopy,
  restoreCloudCopy,
  saveCloudCopy,
  turnOffCloud,
  useCloudStatus,
} from "../data/cloud";
import { planIsEmpty } from "../data/cloudPlan";
import { useAction } from "../data/useAction";

const when = (stamp: string) =>
  new Date(stamp).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Settings card: automatic cloud copy of the plan, without the mural. */
export function CloudCopy({ store }: ScreenProps) {
  const status = useCloudStatus();
  const action = useAction();
  // When off: whether there is a copy in the cloud (undefined while checking).
  const [remoteAt, setRemoteAt] = useState<string | null>();
  const off = status.kind === "off";
  useEffect(() => {
    if (!off) return;
    let live = true;
    fetchCloudCopy()
      .then((copy) => live && setRemoteAt(copy?.updated_at ?? null))
      .catch(() => live && setRemoteAt(null));
    return () => {
      live = false;
    };
  }, [off]);

  const keepHere = () =>
    void action.run(
      () => saveCloudCopy(store.data, "replace"),
      "Pronto: a nuvem agora tem o plano deste aparelho.",
    );
  const useCloud = () => {
    if (
      !planIsEmpty(store.data) &&
      !window.confirm(
        "Trocar o plano deste aparelho pelo da nuvem? O mural e as fotos continuam como estão.",
      )
    )
      return;
    void action.run(
      () => restoreCloudCopy(store),
      "Plano restaurado da nuvem. ✦",
    );
  };

  return (
    <section className="surface" aria-labelledby="cloud-title">
      <Cloud size={25} aria-hidden="true" />
      <h2 id="cloud-title">Cópia do plano na nuvem</h2>
      <p>
        Guarda automaticamente seus sonhos, metas, passos, rotinas e semanas na
        sua conta. Assim você continua de onde parou em outro aparelho ou se os
        dados do navegador forem apagados.
      </p>
      <p className="small muted">
        O mural e as fotos não vão para a nuvem: para eles, continue guardando a
        cópia em arquivo.
      </p>
      {status.kind === "conflict" ? (
        <>
          <p className="notice">
            Outro aparelho guardou uma versão do plano em{" "}
            {when(status.remoteAt)}, e este aparelho também mudou. Qual você
            quer manter?
          </p>
          <div className="inline-actions">
            <button disabled={action.pending} onClick={useCloud}>
              Usar a da nuvem
            </button>
            <button
              className="secondary"
              disabled={action.pending}
              onClick={keepHere}
            >
              Manter a deste aparelho
            </button>
          </div>
        </>
      ) : off ? (
        remoteAt === undefined ? (
          <p className="small muted">Conferindo sua conta…</p>
        ) : remoteAt ? (
          <>
            <p className="notice">
              Encontramos uma cópia do seu plano de {when(remoteAt)}.
            </p>
            <div className="inline-actions">
              <button disabled={action.pending} onClick={useCloud}>
                Restaurar neste aparelho
              </button>
              <button
                className="secondary"
                disabled={action.pending}
                onClick={keepHere}
              >
                Substituir pela deste aparelho
              </button>
            </div>
          </>
        ) : (
          <button disabled={action.pending} onClick={keepHere}>
            Ativar cópia na nuvem
          </button>
        )
      ) : (
        <>
          <p role="status">
            {status.kind === "saving"
              ? "Guardando…"
              : status.kind === "error"
                ? status.message
                : status.savedAt
                  ? `Cópia automática ativa. Última cópia: ${when(status.savedAt)}.`
                  : "Cópia automática ativa."}
          </p>
          <div className="inline-actions">
            <button
              className="secondary"
              disabled={action.pending || status.kind === "saving"}
              onClick={() =>
                void action.run(async () => {
                  await saveCloudCopy(store.data, "now");
                }, "Plano guardado na nuvem.")
              }
            >
              Guardar agora
            </button>
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() =>
                void action.run(
                  turnOffCloud,
                  "Cópia automática desligada neste aparelho. A última cópia continua na nuvem.",
                )
              }
            >
              <CloudOff size={16} aria-hidden="true" /> Desligar
            </button>
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() => {
                if (
                  !window.confirm(
                    "Apagar a cópia do plano da nuvem? O plano neste aparelho continua.",
                  )
                )
                  return;
                void action.run(deleteCloudCopy, "Cópia apagada da nuvem.");
              }}
            >
              Apagar da nuvem
            </button>
          </div>
        </>
      )}
      <Feedback action={action} />
    </section>
  );
}
