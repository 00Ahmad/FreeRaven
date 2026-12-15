import { ChevronDown } from "lucide-react";

import { t } from "@/lib/i18n";
import { ASK_QUIET_ANSWER } from "./AskCard";
import { SidebarPopoverMenu } from "./SidebarPopoverMenu";

export interface AskMoreItem {
  key: string;
  label: string;
  /** the answer's name for assistive tech, when it says more than its label */
  ariaLabel?: string;
  title?: string;
  onSelect: () => void;
}

/** A card's rarer answers, folded under one "More" so the card shows its main answers only. */
export function AskMoreMenu({ items }: { items: readonly AskMoreItem[] }) {
  if (!items.length) return null;
  return (
    <SidebarPopoverMenu
      items={items.map((item) => ({ key: item.key, label: item.label, ariaLabel: item.ariaLabel, title: item.title, onSelect: item.onSelect }))}
      ariaLabel={t("chat.more")}
      placement="above"
      align="end"
      triggerClassName={ASK_QUIET_ANSWER}
      triggerTitle={t("chat.more")}
      renderTrigger={() => <span data-ask-more className="inline-flex items-center gap-1">{t("chat.more")}<ChevronDown size={14} aria-hidden="true" /></span>}
    />
  );
}
