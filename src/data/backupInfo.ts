import { useEffect, useState } from "react";
import { z } from "zod";
import { localDate } from "./model";

// Details of the last backup made in this browser. Kept in localStorage, apart
// from the workspace, so restoring a backup does not change it.
const key = "mural:last-backup:v1";
const changed = "mural:backup-saved";
const infoSchema = z.object({
  at: z.string(),
  name: z.string(),
  size: z.number().nonnegative(),
  method: z.enum(["download", "share"]),
});
export type BackupInfo = z.infer<typeof infoSchema>;

/** Days without a backup before the app reminds the person. */
export const backupReminderDays = 7;

export function backupFileName(date = new Date()) {
  return `mural-dos-sonhos-copia-${localDate(date)}.json`;
}

export function readBackupInfo(): BackupInfo | null {
  try {
    return infoSchema.parse(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return null;
  }
}

export function saveBackupInfo(info: BackupInfo) {
  try {
    localStorage.setItem(key, JSON.stringify(info));
  } catch {
    // The backup file was still created; only the reminder is lost.
  }
  window.dispatchEvent(new Event(changed));
}

export function useBackupInfo() {
  const [info, setInfo] = useState(readBackupInfo);
  useEffect(() => {
    const update = () => setInfo(readBackupInfo());
    window.addEventListener(changed, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(changed, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return info;
}

export function backupIsDue(info: BackupInfo | null, now = Date.now()) {
  if (!info) return true;
  const at = Date.parse(info.at);
  return (
    !Number.isFinite(at) || now - at > backupReminderDays * 24 * 3600 * 1000
  );
}

type Platform = "ios" | "android" | "computer";

export function currentPlatform(): Platform {
  const agent = navigator.userAgent;
  if (
    /iPhone|iPad|iPod/.test(agent) ||
    (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
  )
    return "ios";
  if (/Android/.test(agent)) return "android";
  return "computer";
}

/** Plain-language hint about where the file went. */
export function whereToFind(info: BackupInfo, platform = currentPlatform()) {
  if (info.method === "share")
    return "Você enviou a cópia pelo menu de compartilhar. Ela está onde você escolheu, como o Google Drive, o iCloud ou o seu e-mail.";
  if (platform === "ios") return "Abra o app Arquivos e procure em Downloads.";
  if (platform === "android")
    return "Abra o app Arquivos (ou Downloads) e procure na pasta Download.";
  return "Procure na pasta Downloads do computador.";
}

export function formatBytes(bytes: number) {
  const format = (value: number) =>
    new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value);
  if (bytes >= 1024 ** 3) return `${format(bytes / 1024 ** 3)} GB`;
  if (bytes >= 1024 ** 2) return `${format(bytes / 1024 ** 2)} MB`;
  return `${format(Math.max(bytes, 1024) / 1024)} KB`;
}

export function formatBackupDate(value: string, now = new Date()) {
  const date = new Date(value);
  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  const days = Math.round(
    (Date.parse(localDate(now)) - Date.parse(localDate(date))) / 86400000,
  );
  if (days === 0) return `hoje, às ${time}`;
  if (days === 1) return `ontem, às ${time}`;
  return `${new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(date)} (há ${days} dias)`;
}
