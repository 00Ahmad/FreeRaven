import type { FolderCheck, SharedFolder } from "../../../electron/cloud-sync.mjs";
import { activeLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

const REFUSAL: Record<string, LocaleKey> = {
  "too-broad": "files.refusal.tooBroad", "app-data": "files.refusal.appData", "already-shared": "files.refusal.alreadyShared",
  "not-a-folder": "files.refusal.notAFolder", private: "files.refusal.private",
};

export const count = (value: number) => new Intl.NumberFormat(activeLocale()).format(value);
export const formatBytes = (value: number) => {
  const power = value >= 1024 ** 3 ? 3 : value >= 1024 ** 2 ? 2 : 1;
  return `${new Intl.NumberFormat(activeLocale(), { maximumFractionDigits: power === 3 ? 1 : 0 }).format(value / 1024 ** power)} ${["", "KB", "MB", "GB"][power]}`;
};

export function folderSize(check: FolderCheck): string {
  const files = check.partial ? t("files.countMore", { count: count(check.files) })
    : check.files === 1 ? t("files.countOne") : t("files.count", { count: count(check.files) });
  return `${files} · ${formatBytes(check.bytes)}`;
}

export function refusalText(refusal: string, listed = false): string {
  return t(listed && refusal === "not-a-folder" ? "files.refusal.notAFolderListed" : REFUSAL[refusal] ?? "files.refusal.other");
}

/** A bot's change that met one of the person's is said for a week: theirs kept, the bot's beside it. */
const KEPT_SHOWN_MS = 7 * 24 * 60 * 60_000;

export function folderStatus(folder: SharedFolder, now = Date.now()): string {
  const kept = folder.kept?.[0];
  if (kept && now - kept.at < KEPT_SHOWN_MS && (folder.status === "synced" || folder.status === "copying")) return t("files.status.keptBoth", { file: kept.path, copy: kept.beside });
  if (folder.status === "copying") return t("files.status.copying", { done: count(folder.done), files: count(folder.files) });
  if (folder.status === "confirm-deletes") return t(folder.pendingDeletes === 1 ? "files.status.deletesOne" : "files.status.deletes", { count: count(folder.pendingDeletes) });
  if (folder.status === "problem") return folder.problem || t("files.status.problem");
  return t(folder.status === "waiting" ? "files.status.waiting" : folder.status === "missing" ? "files.status.missing" : "files.status.synced");
}

// Electron wraps what main threw: "Error invoking remote method 'files:share': Error: …". One line of it, no stack.
export function failureText(error: unknown): string {
  const message = (error instanceof Error ? error.message : String(error ?? "")).replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, "");
  const line = message.split("\n")[0]!.trim();
  return line ? t("files.failedWith", { reason: line }) : t("files.failed");
}
