// Loaded by the generated service worker (workbox importScripts): shows the
// reminders sent by the mural-push function and opens the app on a tap.
//
// The server never knows the person's steps: it sends only "it is time". The
// app leaves on this device a small note with the step of now (see
// src/data/pushNote.ts), and the question is written here, from that note.
const noteCache = "mural-push-note";
const noteUrl = "/push-note";

async function readNote() {
  try {
    const answer = await (await caches.open(noteCache)).match(noteUrl);
    return answer ? await answer.json() : null;
  } catch {
    return null;
  }
}

const dayOf = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const daysFrom = (day, today) =>
  Math.round(
    (new Date(`${today}T12:00:00`) - new Date(`${day}T12:00:00`)) / 86400000,
  );

/** The same reminder in the person's own words, when the note allows it. */
function personal(message, note, now) {
  if (!note) return message;
  const today = dayOf(now);
  const sessions = (note.sessions || []).filter(
    (item) => item.days.includes(now.getDay()) && item.marked !== today,
  );
  if (message.tag === "mural-session") {
    const minutes = now.getHours() * 60 + now.getMinutes();
    const next = sessions.find((item) => {
      if (!item.time) return false;
      const [hour, minute] = item.time.split(":").map(Number);
      const left = hour * 60 + minute - minutes;
      return left >= -5 && left <= 20;
    });
    return next
      ? {
          ...message,
          title: next.title,
          body: `Começa às ${next.time}. Já deixa tudo pronto. ✦`,
          url: `/#/passo/${next.id}`,
        }
      : message;
  }
  if (message.tag !== "mural-daily" && message.tag !== "mural-garden")
    return message;
  if (note.cared === today)
    return {
      ...message,
      title: "Hoje você cuidou do seu sonho ✦",
      body: "Quer guardar no diário como foi?",
      url: "/#/diario",
    };
  // A thirsty plant, or days away: the gentle words of the server.
  if (message.tag === "mural-garden") return message;
  if (note.cared && daysFrom(note.cared, today) > 4) return message;
  const choices = [
    ...(note.step ? [{ ...note.step, ask: "Já fez o passo de hoje?" }] : []),
    ...sessions.map((item) => ({ ...item, ask: "Já fez a sessão de hoje?" })),
    ...(note.plant ? [null] : []),
  ];
  if (!choices.length) return message;
  const pick = choices[daysFrom("2026-01-01", today) % choices.length];
  if (!pick)
    return {
      ...message,
      title: "Seu jardim está te esperando 🌱",
      body: "Regar leva um segundo, e cada passo faz ele crescer.",
      url: "/#/jardim",
    };
  return {
    ...message,
    title: pick.ask,
    body: pick.title,
    url: `/#/passo/${pick.id}`,
    // Phones that show no buttons open the step, with the same question.
    actions: [
      { action: "done", title: "Já fiz" },
      { action: "open", title: "Ver o passo" },
    ],
  };
}

self.addEventListener("push", (event) => {
  let sent = {};
  try {
    sent = event.data ? event.data.json() : {};
  } catch {
    sent = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    (async () => {
      const message = personal(sent, await readNote(), new Date());
      await self.registration.showNotification(
        message.title || "Mural dos Sonhos",
        {
          body: message.body || "Seu sonho está esperando por você. ✦",
          icon: "/icons/flor-192.png",
          badge: "/icons/flor-192.png",
          tag: message.tag || "mural",
          data: { url: message.url || "/#/hoje" },
          ...(message.actions ? { actions: message.actions } : {}),
        },
      );
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/";
  const url = new URL(
    event.action === "done" ? `${path}/feito` : path,
    self.location.origin,
  ).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const open = windows.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );
      if (open) {
        await open.focus();
        // A page this worker does not control yet (first visit) cannot be
        // navigated from here: the app goes there by itself (src/App.tsx).
        await open
          .navigate(url)
          .catch(() => open.postMessage({ type: "mural-open", url }));
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
