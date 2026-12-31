import { Check, MoreHorizontal, PanelRight, RefreshCw } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { MENU_GUTTER, MENU_ROW, MENU_SHEET } from "../menu-recipe";

export function FinderMoreMenu({
  inspectorOpen,
  loading,
  onToggleInspector,
  onRefresh,
}: {
  inspectorOpen: boolean;
  loading: boolean;
  onToggleInspector: () => void;
  onRefresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  usePopoverDismiss(open, root, () => setOpen(false));

  const row = (label: string, icon: ReactNode, action: () => void, options: { checked?: boolean; shortcut?: string; disabled?: boolean } = {}) => (
    <button
      type="button"
      role={options.checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={options.checked}
      disabled={options.disabled}
      onClick={() => { setOpen(false); action(); }}
      className={MENU_ROW}
    >
      <span className={cn(MENU_GUTTER, "text-ink-secondary")}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {options.shortcut && <span className="text-[11px] text-ink-tertiary">{options.shortcut}</span>}
      {options.checked !== undefined && <span className={MENU_GUTTER}>{options.checked && <Check size={13} aria-hidden="true" />}</span>}
    </button>
  );

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        data-finder-more
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("chat.more")}
        title={t("chat.more")}
        onClick={() => setOpen((was) => !was)}
        className={cn("flex size-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-ink/[0.06] hover:text-ink", open && "bg-ink/[0.06] text-ink")}
      >
        {loading ? <RefreshCw size={14} className="animate-spin" aria-hidden="true" /> : <MoreHorizontal size={15} aria-hidden="true" />}
      </button>
      {open && (
        <div role="menu" aria-label={t("chat.more")} className={cn(MENU_SHEET, "absolute end-0 top-full z-[110] mt-1.5 min-w-[220px] gap-0 p-1")}>
          {row(t("skillsFinder.toggleInspector"), <PanelRight size={14} aria-hidden="true" />, onToggleInspector, { checked: inspectorOpen, shortcut: "Space" })}
          {row(t("skillsFinder.refresh"), <RefreshCw size={14} aria-hidden="true" />, onRefresh, { disabled: loading })}
        </div>
      )}
    </div>
  );
}
