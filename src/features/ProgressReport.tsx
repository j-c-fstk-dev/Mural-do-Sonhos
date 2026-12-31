import { useState } from "react";
import { AiWorking } from "../components/AiWorking";
import { Feedback, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { aiEnabled, suggest } from "../data/dreamAi";
import { reportContext } from "../data/report";
import { useAction } from "../data/useAction";
import type { Report } from "../../supabase/functions/_shared/plan";

export function ProgressReport({
  store,
  dreamId,
  start,
  end,
  period,
  notes,
  onUse,
  summaryOnly = false,
  hideEmpty = false,
}: ScreenProps & {
  dreamId: string;
  start: string;
  end: string;
  period: "day" | "week";
  notes?: string[];
  onUse?: (report: Report) => void;
  /** Only the AI summary, for screens that already list what happened. */
  summaryOnly?: boolean;
  /** Leave nothing on the screen while nothing happened. */
  hideEmpty?: boolean;
}) {
  const dream = [store.data.dream, ...store.data.other_dreams].find(
    (item) => item.id === dreamId,
  );
  const { entries, goals } = reportContext(store.data, dreamId, start, end);
  const [report, setReport] = useState<Report>();
  const action = useAction();
  const hasEvidence = entries.length > 0 || notes?.some((note) => note.trim());
  if (hideEmpty && !entries.length) return null;
  return (
    <section className="surface">
      <h2>
        {summaryOnly
          ? "Resumo com IA"
          : period === "day"
            ? "Relatório do dia"
            : "Registros da semana"}
      </h2>
      {summaryOnly && (
        <p className="muted">
          A IA lê o que você anotou no diário e os passos que fez, e escreve um
          resumo da semana para você.
        </p>
      )}
      {!summaryOnly && dream?.description && (
        <p className="small muted">Sonho: {dream.description}</p>
      )}
      {summaryOnly ? null : entries.length ? (
        <ol className="timeline report-timeline">
          {entries.map((entry, i) => (
            <li key={i}>
              <span className="timeline-dot" />
              <div>
                <span className="eyebrow">{entry.label}</span>
                <h3>{entry.title}</h3>
                {entry.goal && <p>Etapa: {entry.goal}</p>}
                {entry.detail && (
                  <p className="timeline-note">
                    <strong>Como foi:</strong> {entry.detail}
                  </p>
                )}
                <time dateTime={entry.day}>{formatDate(entry.day)}</time>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">Ainda não há registros neste período.</p>
      )}
      {aiEnabled && (
        <button
          type="button"
          className="secondary"
          disabled={action.pending || !hasEvidence}
          onClick={() =>
            void action.run(async () => {
              const result = await suggest({
                mode: "report",
                period,
                dream: dream?.description.slice(0, 600) || "Meu sonho",
                entries: entries
                  .slice(0, 25)
                  .map((entry) => `${entry.day} · ${entry.text}`.slice(0, 600)),
                goals: goals.slice(0, 12).map((goal) => goal.slice(0, 500)),
                notes:
                  notes
                    ?.map((note) => note.trim().slice(0, 600))
                    .filter(Boolean) ?? [],
              });
              if (result.kind !== "report")
                throw new Error(
                  "A IA não devolveu um relatório. Tente novamente.",
                );
              setReport(result.report);
            })
          }
        >
          {summaryOnly ? "Escrever o resumo com IA" : "Gerar relatório com IA"}
        </button>
      )}
      {period === "day" && !summaryOnly && (
        <p>
          <a href="#/historico">Ver tudo o que já fiz →</a>
        </p>
      )}
      <Feedback action={action} />
      <AiWorking />
      {report && (
        <div aria-live="polite">
          <h3>O que você conquistou</h3>
          <p>{report.wins}</p>
          <h3>O que merece atenção</h3>
          <p>{report.challenges}</p>
          <h3>Para onde seguir</h3>
          <p>{report.next}</p>
          {onUse && (
            <button
              type="button"
              className="text-button"
              onClick={() => onUse(report)}
            >
              Usar como rascunho
            </button>
          )}
        </div>
      )}
    </section>
  );
}
