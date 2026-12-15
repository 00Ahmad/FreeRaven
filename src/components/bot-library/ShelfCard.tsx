import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, Trash2 } from "lucide-react";

import type { ShelfEntry } from "@/lib/bot-shelf";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { MENU_ITEM, MENU_SHEET } from "../menu-recipe";

export function ShelfCard({ entry, disabled, onAdd, onRemove }: { entry: ShelfEntry; disabled: boolean; onAdd: () => void; onRemove: () => void }) {
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setMenu(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", close); };
  }, [menu]);
  return (
    <div ref={root} data-shelf-entry={entry.id} className="relative flex items-center gap-3 rounded-xl bg-card p-3">
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[16px] font-semibold text-accent-text">
        {entry.name.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-medium text-ink" title={entry.name}>{entry.name}</div>
        <div className="truncate text-[12px] text-ink-secondary">{entry.kind === "code" ? t("builder.codeBot") : t("builder.chatBot")}</div>
      </div>
      <button type="button" disabled={disabled} onClick={onAdd}
        className="rounded-full bg-control px-3 py-1 text-[13px] font-medium text-ink hover:bg-raised-hover disabled:opacity-50">{t("builder.install")}</button>
      <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label={entry.name} title={entry.name} disabled={disabled} onClick={() => setMenu(!menu)}
        className="rounded-md p-1 text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50"><MoreHorizontal size={16} /></button>
      {menu && (
        <div role="menu" aria-label={entry.name} className={cn("absolute right-2 top-full z-10 mt-1 min-w-[200px]", MENU_SHEET)}>
          <button type="button" role="menuitem" onClick={() => { setMenu(false); onRemove(); }} className={cn(MENU_ITEM, "text-danger hover:bg-menu-hover")}>
            <Trash2 size={15} aria-hidden="true" />{t("builder.remove")}
          </button>
        </div>
      )}
    </div>
  );
}
