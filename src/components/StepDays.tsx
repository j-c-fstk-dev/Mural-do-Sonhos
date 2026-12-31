import { useId } from "react";
import { stepDays, type Pace } from "../../supabase/functions/_shared/trail";

const choices = [...Array.from({ length: 31 }, (_, i) => i + 1), 45, 60, 90];
const everyDay = [0, 1, 2, 3, 4, 5, 6];
const letters = ["D", "S", "T", "Q", "Q", "S", "S"];
const names = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

/**
 * How often a step is done: once, on some days, or always. A step done always,
 * every day or on some days of the week, becomes a session.
 */
export function PaceField({
  label,
  ariaLabel,
  value,
  from = 1,
  disabled,
  onChange,
}: {
  label: string;
  ariaLabel?: string;
  value: Pace;
  /** The fewest days that can be chosen, besides one. */
  from?: number;
  disabled?: boolean;
  onChange: (pace: Pace) => void;
}) {
  const id = useId();
  const { weekdays } = value;
  const days = stepDays(value.days) ?? 1;
  const list = choices.includes(days)
    ? choices
    : [...choices, days].sort((a, b) => a - b);
  return (
    <div className="pace-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        aria-label={ariaLabel}
        disabled={disabled}
        value={!weekdays ? days : weekdays.length === 7 ? "daily" : "weekly"}
        onChange={({ target }) =>
          onChange(
            target.value === "daily"
              ? { weekdays: everyDay }
              : target.value === "weekly"
                ? { weekdays: [new Date().getDay()] }
                : { days: stepDays(target.value) },
          )
        }
      >
        <optgroup label="Até terminar">
          {list
            .filter((item) => item === 1 || item >= from)
            .map((item) => (
              <option key={item} value={item}>
                {item === 1 ? "1 dia" : `${item} dias`}
              </option>
            ))}
        </optgroup>
        <optgroup label="Sempre (vira sessão)">
          <option value="daily">Todo dia</option>
          <option value="weekly">Semanal</option>
        </optgroup>
      </select>
      {weekdays && (
        <div className="pace-week" role="group" aria-label="Dias da semana">
          {letters.map((letter, day) => {
            const on = weekdays.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                aria-label={names[day]}
                disabled={disabled || (on && weekdays.length === 1)}
                onClick={() =>
                  onChange({
                    weekdays: everyDay.filter((item) =>
                      item === day ? !on : weekdays.includes(item),
                    ),
                  })
                }
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** One circle per day: the next one marks, the last marked one undoes. */
export function DayTicks({
  days,
  done,
  disabled,
  onChange,
}: {
  days: number;
  done: number;
  disabled?: boolean;
  onChange: (done: number) => void;
}) {
  return (
    <ol className="day-ticks">
      {Array.from({ length: days }, (_, index) => {
        const marked = index < done;
        return (
          <li key={index}>
            <button
              type="button"
              aria-pressed={marked}
              aria-label={`Dia ${index + 1}`}
              disabled={disabled || index > done || index < done - 1}
              onClick={() => onChange(marked ? done - 1 : done + 1)}
            >
              {marked ? "✓" : index + 1}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
