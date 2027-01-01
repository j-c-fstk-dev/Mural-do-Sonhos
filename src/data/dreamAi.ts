import { useEffect, useState } from "react";
import { accessClient, readGrant } from "./access";
import { count } from "./metrics";
import { parseSuggestion } from "../../supabase/functions/_shared/plan";

export const aiEnabled =
  !!accessClient && import.meta.env.VITE_MURAL_AI === "on";

// How many AI requests are running, so screens can show that the AI works.
let running = 0;
const busyEvent = "mural:ai-busy";
function setRunning(change: number) {
  running += change;
  window.dispatchEvent(new Event(busyEvent));
}

export function useAiBusy() {
  const [busy, setBusy] = useState(running > 0);
  useEffect(() => {
    const update = () => setBusy(running > 0);
    window.addEventListener(busyEvent, update);
    return () => window.removeEventListener(busyEvent, update);
  }, []);
  return busy;
}

export async function suggest(payload: Record<string, unknown>) {
  setRunning(1);
  try {
    return await request(payload);
  } finally {
    setRunning(-1);
  }
}

/** The kinds of request, as they are named in the counts. */
const kinds: Record<string, string> = {
  trail: "caminho",
  more: "mais-passos",
  stage: "etapa",
  how: "como-fazer",
  report: "resumo",
};

async function request(payload: Record<string, unknown>) {
  if (!aiEnabled || !accessClient || !navigator.onLine)
    throw new Error(
      "A ajuda com IA precisa de conexão. Você pode montar o plano à mão.",
    );
  count("ia_pedido", kinds[String(payload.mode)]);
  const { data, error } = await accessClient.functions.invoke("mural-plan", {
    body: payload,
  });
  if (error) {
    const status = error.context?.status;
    count(
      "ia_falhou",
      status === 429
        ? "limite"
        : status === 403
          ? "sem-acesso"
          : status === 422
            ? "repetida"
            : "sem-resposta",
    );
    throw new Error(
      status === 429
        ? readGrant()?.trialUntil
          ? "Você já usou as sugestões com IA do teste grátis. Dá para continuar à mão ou garantir 1 ano."
          : "Você atingiu o limite de sugestões de hoje."
        : status === 403
          ? "Seu acesso à IA precisa estar ativo."
          : status === 422
            ? "A sugestão repetiu um passo do plano. Você pode criar outro passo."
            : "A IA não conseguiu responder agora. Às vezes ela fica sobrecarregada, e isso costuma passar logo. O que você escreveu continua aqui: tente de novo em alguns minutos ou continue à mão.",
    );
  }
  return parseSuggestion(data);
}
