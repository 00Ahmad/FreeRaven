import { t } from "@/lib/i18n";

export function switcherStatus({ office, onLine }: { office: boolean; onLine: string }): string | null {
  if (office) return t("rail.localPreview");
  return onLine || null;
}
