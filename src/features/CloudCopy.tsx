import { Cloud, CloudOff, Images } from "lucide-react";
import { useEffect, useState } from "react";
import { Feedback, type ScreenProps } from "../components/ui";
import {
  cloudPhotosOn,
  deleteCloudCopy,
  fetchCloudCopy,
  restoreCloudCopy,
  saveCloudCopy,
  setCloudPhotos,
  turnOffCloud,
  useCloudStatus,
} from "../data/cloud";
import {
  muralIsEmpty,
  planOf,
  planPhotoIds,
  planIsEmpty,
  type CloudPlan,
} from "../data/cloudPlan";
import { useAction } from "../data/useAction";

const when = (stamp: string) =>
  new Date(stamp).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const photoCount = (count: number) =>
  count === 1 ? "1 foto" : `${count} fotos`;

/** Photos are compressed to about 300 KB each. */
const sizeText = (count: number) =>
  `${count === 1 ? "É 1 foto" : `São ${count} fotos`}, ${
    count * 0.3 < 1 ? "menos de 1 MB" : `cerca de ${Math.round(count * 0.3)} MB`
  }.`;

type Remote = { updatedAt: string; photos: number | null } | null;

/**
 * Settings card: automatic cloud copy of the plan, and, if the person wants,
 * of the mural with its photos. Everything stays on the device too.
 */
export function CloudCopy({ store }: ScreenProps) {
  const status = useCloudStatus();
  const action = useAction();
  const photos = cloudPhotosOn();
  const photoTotal = planPhotoIds(planOf(store.data, true)).length;
  // The copy in the cloud, when off or in conflict (undefined while checking).
  const [remote, setRemote] = useState<Remote>();
  const off = status.kind === "off";
  const conflict = status.kind === "conflict";
  useEffect(() => {
    if (!off && !conflict) return;
    let live = true;
    fetchCloudCopy()
      .then((copy) => {
        if (!live) return;
        const mural = (copy?.data as CloudPlan | undefined)?.mural;
        setRemote(
          copy
            ? {
                updatedAt: copy.updated_at,
                photos: mural
                  ? planPhotoIds(copy.data as CloudPlan).length
                  : null,
              }
            : null,
        );
      })
      .catch(() => live && setRemote(null));
    return () => {
      live = false;
    };
  }, [off, conflict]);
  const remoteMural = remote?.photos != null;

  const keepHere = () =>
    void action.run(
      () => saveCloudCopy(store, "replace"),
      "Pronto: a nuvem agora tem a versão deste aparelho.",
    );
  const useCloud = () => {
    const replacesMural = remoteMural && !muralIsEmpty(store.data);
    if (
      (replacesMural || !planIsEmpty(store.data)) &&
      !window.confirm(
        replacesMural
          ? "Trocar o plano e o mural deste aparelho pelos da nuvem? Fotos que não estão na nuvem saem deste aparelho. Se quiser, baixe antes uma cópia em arquivo."
          : "Trocar o plano deste aparelho pelo da nuvem? O mural e as fotos continuam como estão.",
      )
    )
      return;
    void action.run(
      () => restoreCloudCopy(store),
      remoteMural
        ? "Plano, mural e fotos restaurados da nuvem. ✦"
        : "Plano restaurado da nuvem. ✦",
    );
  };
  const remoteText = (stamp: string) =>
    remote?.photos != null
      ? `Encontramos uma cópia do seu plano e do mural, com ${photoCount(remote.photos)}, de ${when(stamp)}.`
      : `Encontramos uma cópia do seu plano de ${when(stamp)}.`;

  return (
    <details className="surface fold settings-fold">
      <summary>
        <Cloud size={20} aria-hidden="true" />
        <h2 id="cloud-title">Cópia na nuvem</h2>
      </summary>
      <p>
        Guarda automaticamente seus sonhos, etapas, passos, rotinas e semanas na
        sua conta. Assim você continua de onde parou em outro aparelho ou se os
        dados do navegador forem apagados.
      </p>
      <p className="small muted">
        Tudo continua salvo neste aparelho. O mural e as fotos só vão para a
        nuvem se você escolher.
      </p>
      {conflict ? (
        <>
          <p className="notice">
            A nuvem tem uma versão de {when(status.remoteAt)} diferente da deste
            aparelho. Qual você quer manter?
            {remoteMural &&
              " A versão da nuvem inclui o mural e as fotos: usá-la troca também o mural deste aparelho."}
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
          <CloudProgress />
        </>
      ) : off ? (
        remote === undefined ? (
          <p className="small muted">Conferindo sua conta…</p>
        ) : remote ? (
          <>
            <p className="notice">{remoteText(remote.updatedAt)}</p>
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
            <CloudProgress />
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
              ? (status.detail ?? "Guardando…")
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
                  await saveCloudCopy(store, "now");
                }, "Cópia guardada na nuvem.")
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
                    "Apagar a cópia e as fotos da nuvem? Tudo continua neste aparelho.",
                  )
                )
                  return;
                void action.run(deleteCloudCopy, "Cópia apagada da nuvem.");
              }}
            >
              Apagar da nuvem
            </button>
          </div>
          <div className="cloud-photos">
            <h3>
              <Images size={18} aria-hidden="true" /> Mural, diário e fotos
            </h3>
            {photos ? (
              <>
                <p className="small">
                  O mural, as fotos dele e as fotos do diário também estão na
                  nuvem, e continuam salvos neste aparelho.
                </p>
                <button
                  className="text-button"
                  disabled={action.pending || status.kind === "saving"}
                  onClick={() => {
                    if (
                      !window.confirm(
                        "Tirar o mural e as fotos da nuvem? Eles continuam neste aparelho.",
                      )
                    )
                      return;
                    void action.run(
                      () => setCloudPhotos(store, false),
                      "O mural e as fotos saíram da nuvem. Eles continuam neste aparelho.",
                    );
                  }}
                >
                  Tirar as fotos da nuvem
                </button>
              </>
            ) : (
              <>
                <p className="small">
                  Hoje o mural, as fotos dele e as fotos do diário ficam só
                  neste aparelho. Você pode guardar uma cópia deles também na
                  sua conta.
                  {photoTotal > 0 && ` ${sizeText(photoTotal)}`}
                </p>
                <button
                  className="secondary"
                  disabled={action.pending || status.kind === "saving"}
                  onClick={() =>
                    void action.run(
                      () => setCloudPhotos(store, true),
                      "Mural e fotos guardados na nuvem. ✦",
                    )
                  }
                >
                  Guardar também o mural e as fotos
                </button>
              </>
            )}
          </div>
        </>
      )}
      <Feedback action={action} />
    </details>
  );
}

/** Progress of photos going up or down, when there is any. */
function CloudProgress() {
  const status = useCloudStatus();
  return status.kind === "saving" && status.detail ? (
    <p className="small muted" role="status">
      {status.detail}
    </p>
  ) : null;
}
