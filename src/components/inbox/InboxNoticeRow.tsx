import { Megaphone } from "lucide-react";

import { t } from "@/lib/i18n";

/** A FreeRaven popup waiting in the Inbox: its title, and Open to show the same popup. */
export function InboxNoticeRow({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <div data-inbox-notice-row className="flex items-center gap-2.5 rounded-xl border border-hairline/40 bg-panel px-3 py-2.5">
      <Megaphone size={16} aria-hidden="true" className="shrink-0 text-ink-secondary" />
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{title}</span>
      <button type="button" onClick={onOpen} className="ui-button ui-button-sm ui-button-primary shrink-0 rounded-full px-3">{t("computer.open")}</button>
    </div>
  );
}
