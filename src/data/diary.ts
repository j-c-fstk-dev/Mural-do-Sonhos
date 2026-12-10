import { careDays } from "./garden";
import { localDate, type Workspace } from "./model";

export type Entry = Workspace["diary"][number];

/** The diary written in the week, packed in up to three short notes for the AI. */
export function diaryNotes(entries: Entry[]) {
  const lines = entries
    .slice()
    .sort((a, b) => a.day.localeCompare(b.day))
    .flatMap((entry) => [
      entry.text.trim() && `${entry.day} · Diário: ${entry.text.trim()}`,
      entry.difficulty.trim() &&
        `${entry.day} · Dificuldade: ${entry.difficulty.trim()}`,
    ])
    .filter(Boolean) as string[];
  const notes: string[] = [];
  for (const line of lines) {
    const last = notes.at(-1);
    if (last !== undefined && last.length + line.length + 1 <= 600)
      notes[notes.length - 1] = `${last}\n${line}`;
    else if (notes.length < 3) notes.push(line.slice(0, 600));
    else break;
  }
  return notes;
}

/** A summary of the week with simple rules: no AI needed. */
export function weekSummary(data: Workspace, start: string, end: string) {
  const inWeek = (day: string) => day >= start && day <= end;
  const cared = [...careDays(data)].filter(inWeek).length;
  const steps = data.tasks.filter(
    (task) =>
      task.status === "done" &&
      task.completed_at &&
      inWeek(localDate(new Date(task.completed_at))),
  );
  const goals = data.goals.filter(
    (goal) => goal.reached_at && inWeek(localDate(new Date(goal.reached_at))),
  );
  const entries = data.diary.filter((entry) => inWeek(entry.day));
  return {
    cared,
    total: Math.min(
      7,
      1 +
        Math.round(
          (new Date(`${end}T12:00:00`).getTime() -
            new Date(`${start}T12:00:00`).getTime()) /
            86_400_000,
        ),
    ),
    steps,
    goals,
    entries,
    difficulties: entries.filter((entry) => entry.difficulty.trim()),
    photos: entries.filter((entry) => entry.photo_id),
  };
}

/** The days of a month like 2026-12, with blanks so weeks start on Monday. */
export function monthDays(month: string) {
  const [year, number] = month.split("-").map(Number);
  const first = new Date(year, number - 1, 1, 12);
  const blanks = (first.getDay() + 6) % 7;
  const total = new Date(year, number, 0, 12).getDate();
  return [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length: total }, (_, i) =>
      localDate(new Date(year, number - 1, i + 1, 12)),
    ),
  ];
}

export function shiftMonth(month: string, by: number) {
  const [year, number] = month.split("-").map(Number);
  return localDate(new Date(year, number - 1 + by, 1, 12)).slice(0, 7);
}
