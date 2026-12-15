import { Info } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";
import { ELEVATED_FLOAT, ELEVATED_HOVER } from "../elevated";

export function ChatHeadInfoButton({ botName, open, memoryAlert }: { botName: string; open: boolean; memoryAlert: string | null | undefined }) {
  const dispatch = useStoreDispatch();
  return (
    <button
      type="button"
      data-tour="bot-info" data-chathead-info
      onClick={() => dispatch({ type: "toggleSettings", open: !open, section: !open && memoryAlert ? "memory" : undefined })}
      className={cn("flex size-9 items-center justify-center rounded-full", ELEVATED_FLOAT, ELEVATED_HOVER, open ? "text-accent" : "text-ink-secondary hover:text-ink")}
      title={t("chat.openBotPanel")} aria-label={t("chat.openProfileAria", { name: botName })} aria-expanded={open}
    >
      <Info size={16} />
    </button>
  );
}
