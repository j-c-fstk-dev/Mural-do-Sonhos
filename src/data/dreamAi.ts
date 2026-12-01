import { accessClient } from "./access";
import { parseSuggestion } from "../../supabase/functions/_shared/plan";

export const aiEnabled =
  !!accessClient && import.meta.env.VITE_MURAL_AI === "on";

export async function suggest(payload: Record<string, unknown>) {
  if (!aiEnabled || !accessClient || !navigator.onLine)
    throw new Error(
      "A ajuda com IA precisa de conexão. Você pode montar o plano à mão.",
    );
  const { data, error } = await accessClient.functions.invoke("mural-plan", {
    body: payload,
  });
  if (error) {
    const status = error.context?.status;
    throw new Error(
      status === 429
        ? "Você atingiu o limite de sugestões de hoje."
        : status === 403
          ? "Seu acesso à IA precisa estar ativo."
          : status === 422
            ? "A sugestão repetiu um passo do plano. Você pode criar outro passo."
            : "A IA não respondeu agora. Tente de novo ou continue à mão.",
    );
  }
  return parseSuggestion(data);
}
