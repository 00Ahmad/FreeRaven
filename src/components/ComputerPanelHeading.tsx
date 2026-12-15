import { Info } from "lucide-react";
import { t } from "@/lib/i18n";

export function PanelInfoButton({ onClick }: { onClick: () => void }) {
  const label = t("chat.openBotPanel");
  return (
    <button type="button" data-computer-panel-info onClick={onClick} aria-label={label} title={label}
      className="absolute left-0 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-secondary hover:bg-control hover:text-ink">
      <Info size={18} aria-hidden="true" />
    </button>
  );
}
