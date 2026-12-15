import { CalendarClock, CalendarDays, Pause, Zap, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { SMART_LISTS, type SmartList } from "./smart-lists";

const TILE: Record<SmartList, { icon: LucideIcon; label: LocaleKey; tone: string }> = {
  today: { icon: CalendarDays, label: "chat.day.today", tone: "bg-accent text-accent-ink" },
  scheduled: { icon: CalendarClock, label: "routines.trigger.schedule", tone: "bg-success text-white" },
  events: { icon: Zap, label: "sidebar.nav.triggers", tone: "bg-warning text-white" },
  paused: { icon: Pause, label: "pause.badge", tone: "bg-ink-tertiary text-white" },
};

/** The four lists at the top of Automations, each with its count; one picked narrows the list to it, picked again shows all. */
export function SmartListTiles({ counts, picked, onPick }: { counts: Record<SmartList, number>; picked: SmartList | null; onPick: (list: SmartList | null) => void }) {
  return (
    <div role="group" aria-label={t("automations.title")} className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {SMART_LISTS.map((list) => {
        const { icon: Icon, label, tone } = TILE[list];
        const on = picked === list;
        return (
          <button key={list} type="button" data-automations-smart={list} aria-pressed={on} onClick={() => onPick(on ? null : list)}
            className={cn("flex flex-col gap-2 rounded-xl border px-3 py-2.5 text-left", on ? "border-accent-border bg-accent/10" : "border-hairline/40 bg-card hover:bg-raised")}>
            <span className="flex items-center justify-between">
              <span className={cn("flex size-7 items-center justify-center rounded-full", tone)}><Icon size={15} aria-hidden="true" /></span>
              <span className="text-[20px] font-semibold tabular-nums text-ink">{counts[list]}</span>
            </span>
            <span className="truncate text-[13px] font-medium text-ink-secondary">{t(label)}</span>
          </button>
        );
      })}
    </div>
  );
}
