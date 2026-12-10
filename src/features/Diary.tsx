import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { LocalImage } from "../components/LocalImage";
import {
  Feedback,
  PageTitle,
  Submit,
  type ScreenProps,
} from "../components/ui";
import { formatDate } from "../data/dates";
import { focusDream } from "../data/dreams";
import { compressImage } from "../data/media";
import { localDate, monday, now, rowBase, type Asset } from "../data/model";
import { nextRoutineDay } from "../data/routines";
import { useAction } from "../data/useAction";
import { aiEnabled } from "../data/dreamAi";
import { cloudPhotosOn } from "../data/cloud";
import { ProgressReport } from "./ProgressReport";
import { DiaryCalendar } from "./DiaryCalendar";
import { diaryNotes, weekSummary, type Entry } from "../data/diary";

function EntryForm({
  store,
  day,
  entry,
  heading = true,
}: ScreenProps & { day: string; entry?: Entry; heading?: boolean }) {
  const [text, setText] = useState(entry?.text ?? "");
  const [difficulty, setDifficulty] = useState(entry?.difficulty ?? "");
  const [photo, setPhoto] = useState<Asset | null>(null);
  const [preview, setPreview] = useState("");
  const [dropPhoto, setDropPhoto] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const action = useAction();
  const keptPhoto = dropPhoto ? null : entry?.photo_id;
  return (
    <form
      className="surface diary-form"
      onSubmit={(event) => {
        event.preventDefault();
        void action.run(async () => {
          const remove =
            entry?.photo_id && (photo || dropPhoto) ? [entry.photo_id] : [];
          await store.mutate(
            (data) => {
              const row = data.diary.find((item) => item.day === day);
              const photo_id = photo ? photo.id : (keptPhoto ?? null);
              if (row) {
                row.text = text.trim();
                row.difficulty = difficulty.trim();
                row.photo_id = photo_id;
                row.updated_at = now();
              } else
                data.diary = [
                  {
                    ...rowBase(),
                    day,
                    text: text.trim(),
                    difficulty: difficulty.trim(),
                    photo_id,
                  },
                  ...data.diary,
                ].slice(0, 1500);
            },
            { assets: photo ? [photo] : [], removeAssets: remove },
          );
          setPhoto(null);
          setDropPhoto(false);
          if (preview) URL.revokeObjectURL(preview);
          setPreview("");
        }, "Seu dia foi guardado no diário.");
      }}
    >
      {heading && (
        <h2>{day === localDate() ? "Meu dia de hoje" : formatDate(day)}</h2>
      )}
      <div className="diary-photo">
        {preview ? (
          <img src={preview} alt="Foto do dia escolhida" />
        ) : keptPhoto ? (
          <LocalImage
            assetId={keptPhoto}
            repository={store.repository}
            alt="Foto do dia"
          />
        ) : (
          <button
            type="button"
            className="diary-photo-empty"
            onClick={() => input.current?.click()}
          >
            <Camera size={26} aria-hidden="true" />
            Adicionar a foto do dia
          </button>
        )}
        {(preview || keptPhoto) && (
          <div className="inline-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => input.current?.click()}
            >
              Trocar foto
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                if (preview) URL.revokeObjectURL(preview);
                setPreview("");
                setPhoto(null);
                setDropPhoto(true);
              }}
            >
              Tirar foto
            </button>
          </div>
        )}
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Escolher a foto do dia"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void action.run(async () => {
              const asset = await compressImage(file);
              if (preview) URL.revokeObjectURL(preview);
              setPhoto(asset);
              setPreview(URL.createObjectURL(asset.blob));
            });
          }}
        />
      </div>
      <label>
        Como foi o seu dia?
        <textarea
          value={text}
          maxLength={1000}
          rows={4}
          placeholder="O que você fez, sentiu ou conquistou hoje?"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <label>
        Teve alguma dificuldade?
        <textarea
          value={difficulty}
          maxLength={600}
          rows={2}
          placeholder="Se quiser, conte o que foi difícil."
          onChange={(event) => setDifficulty(event.target.value)}
        />
      </label>
      <Submit pending={action.pending}>
        {entry ? "Salvar as mudanças" : "Guardar no diário"}
      </Submit>
      <p className="small muted">
        {cloudPhotosOn()
          ? "A foto fica neste aparelho e também na sua cópia da nuvem."
          : "A foto fica só neste aparelho e vai junto na cópia de segurança. Para guardar também na nuvem, ligue as fotos em Cópias e ajustes."}
      </p>
      <Feedback action={action} />
    </form>
  );
}

export function Diary({ store }: ScreenProps) {
  const today = localDate();
  const [weeksBack, setWeeksBack] = useState(0);
  const start = nextRoutineDay(monday(), -7 * weeksBack);
  const end = [nextRoutineDay(start, 6), today].sort()[0];
  const summary = weekSummary(store.data, start, end);
  const todayEntry = store.data.diary.find((entry) => entry.day === today);
  const dream = focusDream(store.data);
  const action = useAction();
  return (
    <>
      <PageTitle eyebrow="MEU DIÁRIO DIGITAL" title="Meu diário">
        Uma foto e algumas palavras sobre o seu dia. No fim da semana, você vê
        tudo o que conquistou.
      </PageTitle>
      <EntryForm key={today} store={store} day={today} entry={todayEntry} />
      <DiaryCalendar
        store={store}
        renderEntry={(day, entry) => (
          <EntryForm
            key={day}
            store={store}
            day={day}
            entry={entry}
            heading={false}
          />
        )}
      />
      <section className="surface diary-week">
        <div className="diary-week-heading">
          <h2>
            {weeksBack === 0
              ? "Minha semana"
              : weeksBack === 1
                ? "Semana passada"
                : `Semana de ${formatDate(start)}`}
          </h2>
          <div className="inline-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setWeeksBack((value) => value + 1)}
            >
              ← Semana anterior
            </button>
            {weeksBack > 0 && (
              <button
                type="button"
                className="secondary"
                onClick={() => setWeeksBack((value) => value - 1)}
              >
                Próxima semana →
              </button>
            )}
          </div>
        </div>
        <p className="small muted">
          {formatDate(start)} até {formatDate(end)}
        </p>
        <ul className="diary-summary" aria-label="Resumo da semana">
          <li>
            <strong>
              {summary.cared} de {summary.total}
            </strong>
            dias cuidando do seu sonho
          </li>
          <li>
            <strong>{summary.steps.length}</strong>
            {summary.steps.length === 1 ? "passo feito" : "passos feitos"}
          </li>
          <li>
            <strong>{summary.goals.length}</strong>
            {summary.goals.length === 1 ? "meta alcançada" : "metas alcançadas"}
          </li>
          <li>
            <strong>{summary.entries.length}</strong>
            {summary.entries.length === 1 ? "dia no diário" : "dias no diário"}
          </li>
        </ul>
        {(summary.steps.length > 0 || summary.goals.length > 0) && (
          <>
            <h3>Conquistas</h3>
            <ul className="diary-list">
              {summary.goals.map((goal) => (
                <li key={goal.id}>🏆 Meta alcançada: {goal.title}</li>
              ))}
              {summary.steps.slice(0, 12).map((task) => (
                <li key={task.id}>✓ {task.title}</li>
              ))}
            </ul>
          </>
        )}
        {summary.difficulties.length > 0 && (
          <>
            <h3>Dificuldades</h3>
            <ul className="diary-list">
              {summary.difficulties.map((entry) => (
                <li key={entry.id}>
                  <span className="muted">{formatDate(entry.day)}:</span>{" "}
                  {entry.difficulty}
                </li>
              ))}
            </ul>
          </>
        )}
        {!summary.entries.length &&
          !summary.steps.length &&
          !summary.goals.length && (
            <p className="muted">
              Nada anotado nesta semana ainda. Escreva sobre o seu dia ou faça
              um passo.
            </p>
          )}
        {summary.entries.length > 0 && (
          <>
            <h3>Dias no diário</h3>
            <ol className="diary-entries">
              {summary.entries
                .slice()
                .sort((a, b) => b.day.localeCompare(a.day))
                .map((entry) => (
                  <li key={entry.id} className="diary-entry">
                    {entry.photo_id && (
                      <LocalImage
                        assetId={entry.photo_id}
                        repository={store.repository}
                        alt={`Foto do dia ${formatDate(entry.day)}`}
                        className="diary-entry-photo"
                      />
                    )}
                    <div>
                      <time dateTime={entry.day}>{formatDate(entry.day)}</time>
                      {entry.text && <p>{entry.text}</p>}
                      {entry.difficulty && (
                        <p className="small">
                          <strong>Dificuldade:</strong> {entry.difficulty}
                        </p>
                      )}
                      <button
                        type="button"
                        className="text-button"
                        aria-label={`Apagar o dia ${formatDate(entry.day)} do diário`}
                        disabled={action.pending}
                        onClick={() => {
                          if (
                            !window.confirm(
                              "Apagar este dia do diário? A foto também sai.",
                            )
                          )
                            return;
                          void action.run(
                            () =>
                              store.mutate(
                                (data) => {
                                  data.diary = data.diary.filter(
                                    (item) => item.id !== entry.id,
                                  );
                                },
                                {
                                  removeAssets: entry.photo_id
                                    ? [entry.photo_id]
                                    : [],
                                },
                              ),
                            "Dia apagado do diário.",
                          );
                        }}
                      >
                        <Trash2 size={15} /> Apagar
                      </button>
                    </div>
                  </li>
                ))}
            </ol>
          </>
        )}
        <Feedback action={action} />
      </section>
      {aiEnabled && (
        <ProgressReport
          summaryOnly
          key={start + summary.entries.length}
          store={store}
          dreamId={dream.id}
          start={start}
          end={end}
          period="week"
          notes={diaryNotes(summary.entries)}
        />
      )}
    </>
  );
}
