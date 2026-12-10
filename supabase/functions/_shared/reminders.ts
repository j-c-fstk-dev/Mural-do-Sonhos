// Reminder texts. They never mention the person's plan: the server only knows
// when the app was last opened, when a session starts and the last day the
// plant was cared for.

export type Reminder = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

const title = "Mural dos Sonhos";

// Grouped by how many days the app has not been opened.
const tiers: { upTo: number; messages: string[] }[] = [
  {
    upTo: 1,
    messages: [
      "Mais um passo hoje e seu sonho fica mais perto. ✦",
      "Que tal 5 minutinhos para o seu sonho hoje?",
      "Seu próximo passo está esperando por você.",
      "Um passo pequeno hoje vale mais que um passo grande nunca.",
      "Você começou algo bonito. Bora continuar?",
      "Hoje é um bom dia para avançar no seu sonho.",
      "Constância vence pressa. Dê o passo de hoje.",
      "Abra seu mural e veja o quanto você já caminhou.",
      "Seu sonho cresce um pouquinho a cada dia que você aparece.",
      "Lembrete carinhoso: seu plano conta com você hoje.",
    ],
  },
  {
    upTo: 3,
    messages: [
      "Seu sonho continua te esperando. Que tal 5 minutinhos?",
      "Faz uns dias que a gente não se vê. Seu próximo passo segue aqui.",
      "Recomeçar é parte do caminho. Um passo pequeno já conta.",
      "Seu mural sentiu sua falta. Vamos dar o passo de hoje?",
      "Não precisa ser perfeito, só precisa continuar.",
      "Dois minutos hoje já mantêm seu sonho em movimento.",
      "Lembra por que você começou? Seu sonho ainda está aqui.",
      "Um passo de cada vez. O de hoje pode ser bem pequeno.",
    ],
  },
  {
    upTo: 7,
    messages: [
      "Pequenos passos, repetidos, viram grandes conquistas. Volte quando puder.",
      "A vida às vezes aperta. Seu sonho espera você sem pressa.",
      "Que tal olhar seu mural hoje e escolher um passo bem pequeno?",
      "Todo sonho realizado teve dias de pausa. O importante é voltar.",
      "Seu plano está guardado do jeito que você deixou.",
      "Um recomeço leve: abra o app e veja só o próximo passo.",
      "Você não perdeu nada. Pode continuar exatamente de onde parou.",
      "Seu eu do futuro vai agradecer pelo passo de hoje.",
    ],
  },
  {
    upTo: 29,
    messages: [
      "Tudo bem dar uma pausa. Seu plano está guardado do jeito que você deixou.",
      "Seu sonho ainda importa. Quando quiser, ele está aqui.",
      "Que tal rever seu mural? Às vezes é só disso que a gente precisa.",
      "Sonhos não têm prazo de validade. Volte quando fizer sentido.",
      "Um passo pequeno pode reacender tudo. Seu plano te espera.",
      "Seu mural continua aqui, com tudo o que você sonhou.",
    ],
  },
];

const farewell =
  "Vamos dar um tempo nos lembretes. Seu sonho e seu plano continuam guardados aqui para quando você quiser voltar. ✦";

/** Days since 1970 in UTC: rotates the texts so the same one never repeats. */
function dayNumber(now: Date) {
  return Math.floor(now.getTime() / 86_400_000);
}

export function dailyReminder(daysAway: number, now = new Date()): Reminder {
  const tier = tiers.find((item) => daysAway <= item.upTo);
  const body = tier
    ? tier.messages[dayNumber(now) % tier.messages.length]
    : farewell;
  return { title, body, url: "/#/hoje", tag: "mural-daily" };
}

/** The plant went without care: 2 days thirsty, 3 wilting, 5 dry. */
export function gardenReminder(careAway: number): Reminder {
  const body =
    careAway <= 2
      ? "Sua planta está com sede. 💧 Um passo, uma linha no diário ou um toque em Regar já resolvem."
      : careAway <= 4
        ? "Sua planta está murchando. Que tal cuidar dela hoje? Bastam 2 minutinhos."
        : "Sua planta secou, mas ainda dá tempo: volte a cuidar e ela se recupera. 🌱";
  return { title, body, url: "/#/jardim", tag: "mural-garden" };
}

export function sessionReminder(): Reminder {
  return {
    title,
    body: "Sua sessão começa em 15 minutos. Já deixa tudo pronto. ✦",
    url: "/#/hoje",
    tag: "mural-session",
  };
}

export function testReminder(): Reminder {
  return {
    title,
    body: "Pronto! Os lembretes estão funcionando neste aparelho. ✦",
    url: "/#/ajustes",
    tag: "mural-test",
  };
}
