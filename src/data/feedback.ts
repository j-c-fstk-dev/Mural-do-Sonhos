import { accessClient } from "./access";

export const supportEmail = "natejorgek@gmail.com";
export const feedbackMaxLength = 2000;
export type FeedbackKind = "erro" | "sugestao";

/** Messages are saved in the account's project; without it, only by e-mail. */
export const feedbackAvailable = !!accessClient;

/** What goes along with the message, shown to the person before sending. */
export function feedbackDevice() {
  return `${navigator.userAgent} · tela ${window.innerWidth}×${window.innerHeight}`;
}

export async function sendFeedback(kind: FeedbackKind, message: string) {
  if (!navigator.onLine)
    throw new Error(
      "Você está sem internet. Seu texto continua aqui: envie quando a conexão voltar.",
    );
  const { data, error } = await accessClient!.rpc("mural_feedback_send", {
    p_kind: kind,
    p_message: message.trim(),
    p_app_version: __APP_VERSION__,
    p_device: feedbackDevice(),
  });
  if (data === "limited")
    throw new Error(
      "Você já enviou 10 mensagens nas últimas 24 horas. Tente de novo mais tarde.",
    );
  if (error || data !== "saved")
    throw new Error(
      "Não foi possível enviar agora. Seu texto continua aqui: tente de novo ou use o e-mail abaixo.",
    );
}
