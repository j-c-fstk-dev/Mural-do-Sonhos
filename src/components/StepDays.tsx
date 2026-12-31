import { stepDays } from "../../supabase/functions/_shared/trail";

const choices = [...Array.from({ length: 31 }, (_, i) => i + 1), 45, 60, 90];

/** How many days a step takes. One day is the usual step. */
export function DaysSelect({
  value,
  from = 1,
  onChange,
  ...rest
}: {
  value?: number;
  /** The fewest days that can be chosen, besides one. */
  from?: number;
  onChange: (days: number | undefined) => void;
} & Omit<React.ComponentProps<"select">, "value" | "onChange">) {
  const days = stepDays(value) ?? 1;
  const list = choices.includes(days)
    ? choices
    : [...choices, days].sort((a, b) => a - b);
  return (
    <select
      {...rest}
      value={days}
      onChange={(event) => onChange(stepDays(event.target.value))}
    >
      {list
        .filter((item) => item === 1 || item >= from)
        .map((item) => (
          <option key={item} value={item}>
            {item === 1 ? "1 dia" : `${item} dias`}
          </option>
        ))}
    </select>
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
