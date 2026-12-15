import { LayoutGrid } from "lucide-react";
import { useId, useRef, useState } from "react";

import { popoverClosesOnKey, usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import { useMenuMotion } from "../MenuMotion";
import { returnMenuFocus, useMenuPress } from "../menu-press";
import { useAutomationsNeedYou } from "../SidebarFooterNav";
import { ToolsPopup } from "./ToolsPopup";
import type { ToolTileEntry } from "./use-tool-tiles";

export function SidebarToolsRow() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const motion = useMenuMotion(open);
  const attention = useAutomationsNeedYou();
  const press = useMenuPress(() => setOpen((was) => !was), { focusesMenu: true, open });

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) returnMenuFocus(triggerRef.current, press.last.current, sheetRef.current);
  };
  const inside = useRef({ contains: (target: unknown) => [triggerRef.current, sheetRef.current].some((node) => node?.contains(target as Node)) });
  usePopoverDismiss(open, inside, () => close(true));

  const choose = (entry: ToolTileEntry) => {
    entry.open();
    close(true);
  };

  return (
    <div className="px-3 pb-1">
      <button
        ref={triggerRef}
        type="button"
        data-tour="tools"
        data-sidebar-tools=""
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        {...press.triggerProps}
        onKeyDown={(event) => {
          if (open && popoverClosesOnKey({ key: event.key, defaultPrevented: event.defaultPrevented, isComposing: event.nativeEvent.isComposing })) {
            event.preventDefault();
            event.stopPropagation();
            close(true);
          } else if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            press.last.current = "keyboard";
            setOpen(true);
          }
        }}
        className="flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-raised/60 focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <span className={cn("relative grid size-8 shrink-0 place-items-center rounded-full", open ? "bg-ink/[0.16] text-ink" : "bg-raised text-ink-secondary")}>
          <LayoutGrid size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-ink">{t("sidebar.tools")}</span>
        {attention && <span data-testid="routines-attention" aria-hidden="true" className="size-2 shrink-0 rounded-full bg-danger" />}
      </button>
      {motion.shown && (
        <ToolsPopup id={popupId} anchorRef={triggerRef} sheetRef={sheetRef} enterClass={motion.className} onChoose={choose} onEscape={() => close(true)} />
      )}
    </div>
  );
}
