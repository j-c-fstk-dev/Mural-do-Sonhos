import { download } from "./download";
import { countOnce } from "./metrics";

/** The app's address, to go along with what is shared. */
export function appLink() {
  return `${location.origin}${location.pathname}`;
}

/**
 * Shares a picture with the phone's share sheet (WhatsApp, Instagram...).
 * Where the browser can't share files, the picture is downloaded instead.
 * Says what happened, or null when the person closed the share sheet.
 */
export async function shareImage(
  blob: Blob,
  filename: string,
  text: string,
): Promise<"shared" | "downloaded" | null> {
  const file = new File([blob], filename, { type: blob.type || "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text}\n${appLink()}` });
      countOnce("app_compartilhou");
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return null;
      // Some browsers refuse at the last moment: download instead.
    }
  }
  download(blob, filename);
  countOnce("app_compartilhou");
  return "downloaded";
}

export function shareMessage(result: "shared" | "downloaded" | null) {
  return result === "downloaded"
    ? "Imagem baixada. Agora é só enviar ou postar."
    : result === "shared"
      ? "Imagem compartilhada."
      : "";
}
