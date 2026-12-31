import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { LocalImage } from "../components/LocalImage";
import { Modal, type ScreenProps } from "../components/ui";
import { formatDate } from "../data/dates";
import { careDays } from "../data/garden";
import { localDate } from "../data/model";
import { monthDays, shiftMonth, type Entry } from "../data/diary";
import type { ReactNode } from "react";

const weekdays = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

/**
 * The diary as a month: each day with its photo, or a mark when there are
 * words or care. A day opens to read it or write about it.
 */
export function DiaryCalendar({
  store,
  renderEntry,
}: ScreenProps & {
  renderEntry: (day: string, entry: Entry | undefined) => ReactNode;
}) {
  const today = localDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [open, setOpen] = useState<string | null>(null);
  const entries = new Map(store.data.diary.map((entry) => [entry.day, entry]));
  const cared = careDays(store.data);
  const monthName = new Date(`${month}-01T12:00:00`).toLocaleDateString(
    "pt-BR",
    { month: "long", year: "numeric" },
  );
  const title = monthName[0].toUpperCase() + monthName.slice(1);
  const inMonth = monthDays(month).filter(Boolean) as string[];
  const written = inMonth.filter((day) => entries.has(day)).length;
  const caredDays = inMonth.filter((day) => cared.has(day)).length;
  return (
    <section className="surface diary-calendar" aria-labelledby="diary-month">
      <div className="diary-week-heading">
        <h2 id="diary-month">Meu mês</h2>
        <div className="diary-month-nav">
          <button
            type="button"
            className="secondary icon-button"
            aria-label="Mês anterior"
            onClick={() => setMonth((value) => shiftMonth(value, -1))}
          >
            <ChevronLeft size={20} />
          </button>
          <span className="diary-month-name">{title}</span>
          <button
            type="button"
            className="secondary icon-button"
            aria-label="Próximo mês"
            disabled={month >= today.slice(0, 7)}
            onClick={() => setMonth((value) => shiftMonth(value, 1))}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
      <p className="small muted">
        {written === 1 ? "1 dia no diário" : `${written} dias no diário`} ·{" "}
        {caredDays === 1
          ? "1 dia cuidando do sonho"
          : `${caredDays} dias cuidando do sonho`}
        . Toque em um dia para abrir.
      </p>
      <div className="diary-days" role="group" aria-label={`Dias de ${title}`}>
        {weekdays.map((name) => (
          <span key={name} className="diary-weekday" aria-hidden="true">
            {name}
          </span>
        ))}
        {monthDays(month).map((day, i) => {
          if (!day) return <span key={`blank-${i}`} aria-hidden="true" />;
          const entry = entries.get(day);
          const future = day > today;
          const label = [
            formatDate(day),
            entry?.photo_id ? "com foto" : entry ? "com anotação" : "",
            cared.has(day) ? "dia de cuidado" : "",
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <button
              key={day}
              type="button"
              className="diary-day"
              data-today={day === today || undefined}
              data-cared={cared.has(day) || undefined}
              data-written={(entry && !entry.photo_id) || undefined}
              disabled={future}
              aria-label={label}
              onClick={() => setOpen(day)}
            >
              {entry?.photo_id && (
                <LocalImage
                  assetId={entry.photo_id}
                  repository={store.repository}
                  alt=""
                  className="diary-day-photo"
                />
              )}
              <span className="diary-day-number">{Number(day.slice(8))}</span>
            </button>
          );
        })}
      </div>
      <p className="diary-legend small muted" aria-hidden="true">
        <span>
          <i className="diary-legend-care" /> cuidou do sonho
        </span>
        <span>
          <i className="diary-legend-note" /> escreveu no diário
        </span>
      </p>
      {open && (
        <Modal
          title={open === today ? "Meu dia de hoje" : formatDate(open)}
          onClose={() => setOpen(null)}
        >
          {renderEntry(open, entries.get(open))}
        </Modal>
      )}
    </section>
  );
}
