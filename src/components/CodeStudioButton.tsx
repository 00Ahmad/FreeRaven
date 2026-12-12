import { Code2 } from "lucide-react";

import { openCodeStudio, useCodeStudio } from "@/lib/code-studio";
import { t } from "@/lib/i18n";

import { ELEVATED_FLOAT, ELEVATED_HOVER } from "./elevated";

/** Opens or closes the code studio beside this bot's chat. */
export function CodeStudioButton({ botId }: { botId: string }) {
  const open = useCodeStudio() === botId;
  return (
    <button type="button" aria-pressed={open} title={t("studio.toggle")} aria-label={t("studio.toggle")} onClick={() => openCodeStudio(open ? null : botId)}
      className={`relative flex size-9 items-center justify-center rounded-full ${ELEVATED_FLOAT} ${ELEVATED_HOVER} ${open ? "text-accent" : "text-ink-secondary hover:text-ink"}`}>
      <Code2 size={16} />
    </button>
  );
}
