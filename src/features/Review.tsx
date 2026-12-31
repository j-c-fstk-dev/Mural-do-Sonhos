import { ProgressReport } from "./ProgressReport";
import { WeekSummary } from "./Diary";
import { diaryNotes, weekSummary } from "../data/diary";
import { focusDream } from "../data/dreams";
import { nextRoutineDay } from "../data/routines";
import { formatDate } from "../data/dates";
import { useAction } from "../data/useAction";
import { useState } from "react";
import {
  localDate,
  monday,
  now,
  rowBase,
  type Review as ReviewRow,
} from "../data/model";
import {
  Feedback,
  PageTitle,
  Submit,
  type ScreenProps,
} from "../components/ui";
export function Review({ store }: ScreenProps) {
  const dream = focusDream(store.data);
  return <DreamReview key={dream.id} store={store} dreamId={dream.id} />;
}
function DreamReview({ store, dreamId }: ScreenProps & { dreamId: string }) {
  const reviews = store.data.reviews.filter((row) => row.dream_id === dreamId);
  const current = reviews.find((row) => row.week_of === monday());
  const [editingId, setEditingId] = useState(current?.id || "");
  const [wins, setWins] = useState(current?.wins || "");
  const [challenges, setChallenges] = useState(current?.challenges || "");
  const [next, setNext] = useState(current?.next_step || "");
  const action = useAction();
  function edit(row: ReviewRow) {
    setEditingId(row.id);
    setWins(row.wins);
    setChallenges(row.challenges);
    setNext(row.next_step);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const selected = reviews.find((row) => row.id === editingId);
  const start = selected?.week_of || monday();
  const end = [nextRoutineDay(start, 6), localDate()].sort()[0];
  return (
    <>
      <PageTitle eyebrow="COMO FOI?" title="Minha semana">
        Aqui você vê o que avançou e o que precisa de atenção.
      </PageTitle>
      <div className="review-layout">
        <div className="review-main">
          <WeekSummary store={store} />
          <ProgressReport
            key={start}
            store={store}
            dreamId={dreamId}
            start={start}
            end={end}
            period="week"
            notes={[
              wins,
              challenges,
              next,
              ...diaryNotes(weekSummary(store.data, start, end).entries),
            ]}
            onUse={(report) => {
              if (
                (wins || challenges || next) &&
                !window.confirm(
                  "Trocar o texto dos três campos pelo rascunho da IA?",
                )
              )
                return;
              setWins(report.wins);
              setChallenges(report.challenges);
              setNext(report.next);
              document
                .getElementById("review-form")
                ?.scrollIntoView({ behavior: "smooth" });
            }}
          />
          <section className="surface" id="review-form">
            <p className="eyebrow">
              SEMANA DE {formatDate(start)} A {formatDate(end)}
            </p>
            <h2>Como foi sua semana?</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void action.run(
                  () =>
                    store.mutate((data) => {
                      const existing =
                        data.reviews.find(
                          (row) =>
                            row.dream_id === dreamId && row.id === editingId,
                        ) ||
                        data.reviews.find(
                          (row) =>
                            row.dream_id === dreamId &&
                            row.week_of === monday(),
                        );
                      if (existing)
                        Object.assign(existing, {
                          wins: wins.trim(),
                          challenges: challenges.trim(),
                          next_step: next.trim(),
                          updated_at: now(),
                        });
                      else
                        data.reviews.unshift({
                          ...rowBase(),
                          dream_id: dreamId,
                          week_of: monday(),
                          wins: wins.trim(),
                          challenges: challenges.trim(),
                          next_step: next.trim(),
                        });
                    }),
                  "Sua semana foi salva.",
                );
              }}
            >
              <label>
                O que deu certo?
                <textarea
                  required
                  rows={3}
                  maxLength={4000}
                  value={wins}
                  onChange={(event) => setWins(event.target.value)}
                />
              </label>
              <label>
                O que foi difícil?
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={challenges}
                  onChange={(event) => setChallenges(event.target.value)}
                />
              </label>
              <label>
                O que você quer tentar agora?
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                />
              </label>
              <Feedback action={action} />
              <div className="inline-actions">
                <Submit pending={action.pending}>Salvar minha semana</Submit>
                <a href="#/plano">Ver a minha trilha →</a>
              </div>
            </form>
          </section>
        </div>
        <aside className="surface review-history">
          <h2>Semanas passadas</h2>
          {!reviews.length && (
            <p className="muted">Suas anotações vão aparecer aqui.</p>
          )}
          {reviews.map((row) => (
            <button
              key={row.id}
              className={`review-link ${editingId === row.id ? "active" : ""}`}
              onClick={() => edit(row)}
            >
              <strong>Semana de {formatDate(row.week_of)}</strong>
              <span>{row.wins.slice(0, 90)}</span>
            </button>
          ))}
          {selected && selected.week_of !== monday() && (
            <button
              className="secondary"
              onClick={() => {
                const row = reviews.find((item) => item.week_of === monday());
                setEditingId(row?.id || "");
                setWins(row?.wins || "");
                setChallenges(row?.challenges || "");
                setNext(row?.next_step || "");
              }}
            >
              Voltar à semana atual
            </button>
          )}
        </aside>
      </div>
    </>
  );
}
