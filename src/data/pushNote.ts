import { focusDream } from "./dreams";
import { careDays } from "./garden";
import { localDate, marksOn, type Workspace } from "./model";
import { dreamTrail, todaySteps } from "./trail";

// A small note left on this device for its reminders: public/push-sw.js reads
// it to ask about the step of today by its name. It never goes to the server.
// The two names below are repeated there.
const noteCache = "mural-push-note";
const noteUrl = "/push-note";

export type PushNote = {
  /** The last day with a step, a page of the diary or a watering. */
  cared: string | null;
  plant: boolean;
  step: { id: string; title: string } | null;
  sessions: {
    id: string;
    title: string;
    days: number[];
    time: string | null;
    /** The last day it was marked, if that is today. */
    marked: string | null;
  }[];
};

export function pushNote(data: Workspace, today = localDate()): PushNote {
  const dream = focusDream(data);
  const open = !dream.archived && !dream.achieved_at;
  const trail = dreamTrail(data, dream);
  const step = open ? todaySteps(trail, today).next : undefined;
  return {
    cared:
      [...careDays(data)]
        .filter((day) => day <= today)
        .sort()
        .at(-1) ?? null,
    plant: !!data.garden.plant,
    step: step ? { id: step.id, title: step.title } : null,
    sessions: (dream.archived ? [] : trail.stages)
      .flatMap((stage) => stage.sessions)
      .map((task) => ({
        id: task.id,
        title: task.title,
        days: task.weekdays!,
        time: task.time ?? null,
        marked: marksOn(task, today) ? today : null,
      })),
  };
}

let written: string | undefined;

/** Leaves the note, or takes it away with null. */
export async function writePushNote(note: PushNote | null) {
  if (!("caches" in window)) return;
  const text = JSON.stringify(note);
  if (text === written) return;
  const cache = await caches.open(noteCache);
  if (note)
    await cache.put(
      noteUrl,
      new Response(text, { headers: { "Content-Type": "application/json" } }),
    );
  else await cache.delete(noteUrl);
  written = text;
}
