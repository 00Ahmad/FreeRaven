import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, type KeyboardEvent, type RefObject } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { goalsIn, singlesIn } from "@/lib/office/departments";
import { chipCounts, STATUS_CHIPS, toggleChip, type StatusChip } from "@/lib/office/office-find";
import { setChips, setFindQuery, stepFind, useOfficeFilter, useOfficeFind } from "@/lib/office/office-find-store";
import type { LocaleKey } from "@/locales";
import { ShortcutHint } from "../ShortcutHint";
import { useOffice } from "./office-context";

const CHIP_LABEL: Record<StatusChip, LocaleKey> = {
  "needs-you": "office.find.chip.needsYou",
  working: "office.find.chip.working",
  failed: "office.find.chip.failed",
  qa: "office.board.qa",
  done: "office.find.chip.done",
  approved: "office.find.chip.approved",
};

const ICON_BUTTON = "ui-icon-button size-6 shrink-0 rounded-full text-ink-secondary touch:size-10";

function useFindShortcut(input: RefObject<HTMLInputElement | null>): void {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "f") return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [input]);
}

function FindBox() {
  const { query, cursor, found } = useOfficeFind();
  const input = useRef<HTMLInputElement>(null);
  useFindShortcut(input);
  const searching = query.trim() !== "";
  const stepping = searching && found !== null && found > 0;
  const position = stepping ? ((cursor % found) + found) % found + 1 : 0;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      stepFind(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape" && query) {
      event.preventDefault();
      event.stopPropagation();
      setFindQuery("");
    }
  };
  return (
    <div className="flex h-8 w-[264px] shrink-0 items-center gap-1 rounded-full bg-inset ps-3 pe-1 ring-[0.5px] ring-ink/[0.12] focus-within:ring-ink/30 max-sm:w-full touch:h-11">
      <Search size={14} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
      <input ref={input} type="search" data-office-find-input value={query} onChange={(event) => setFindQuery(event.target.value)} onKeyDown={onKeyDown}
        placeholder={t("office.find.placeholder")} aria-label={t("office.find.placeholder")} enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent ps-1 text-[13px] text-ink outline-none placeholder:text-ink-tertiary [&::-webkit-search-cancel-button]:hidden" />
      <span aria-live="polite" data-office-find-count className="shrink-0 text-[12px] tabular-nums text-ink-secondary">
        {searching && found !== null && (stepping ? t("office.find.position", { index: position, count: found }) : t("office.find.none"))}
      </span>
      {stepping && found > 1 && (
        <>
          <button type="button" data-office-find-previous onClick={() => stepFind(-1)} aria-label={t("office.find.previous")} title={t("office.find.previous")} className={ICON_BUTTON}><ChevronUp size={14} aria-hidden="true" /></button>
          <button type="button" data-office-find-next onClick={() => stepFind(1)} aria-label={t("office.find.next")} title={t("office.find.next")} className={ICON_BUTTON}><ChevronDown size={14} aria-hidden="true" /></button>
        </>
      )}
      {searching
        ? <button type="button" data-office-find-clear onClick={() => { setFindQuery(""); input.current?.focus(); }} aria-label={t("office.find.clear")} title={t("office.find.clear")} className={ICON_BUTTON}><X size={14} aria-hidden="true" /></button>
        : <span className="pe-1.5 max-sm:hidden"><ShortcutHint id="find-conversation" /></span>}
    </div>
  );
}

function Chip({ on, label, count, onClick, chip }: { on: boolean; label: string; count: number; onClick: () => void; chip?: StatusChip }) {
  return (
    <button type="button" data-office-chip={chip ?? "all"} aria-pressed={on} onClick={onClick}
      className={cn("ui-pill h-7 min-h-7 shrink-0 gap-1.5 px-2.5 text-[12px] touch:h-10 touch:min-h-10", on && "border-accent/40 bg-accent/10 text-accent-text")}>
      {label}<span className={cn("tabular-nums", !on && "text-ink-tertiary")}>{count}</span>
    </button>
  );
}

/** The words to find and the status chips, shared by the Team map, Work and the Project map. */
export function OfficeFindBar() {
  const { view, department } = useOffice();
  const { chips } = useOfficeFilter(department);
  const counts = useMemo(() => chipCounts(goalsIn(view, department), singlesIn(view, department), department), [view, department]);
  const total = STATUS_CHIPS.reduce((sum, chip) => sum + counts[chip], 0);
  return (
    <div data-office-find role="search" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hairline/40 px-4 py-2">
      <FindBox />
      <div role="group" aria-label={t("office.find.filters")} className="-my-1 flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:px-4 max-sm:[mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-16px),transparent)]">
        <Chip on={chips.length === 0} label={t("office.find.all")} count={total} onClick={() => setChips(department, [])} />
        {STATUS_CHIPS.map((chip) => (
          <Chip key={chip} chip={chip} on={chips.includes(chip)} label={t(CHIP_LABEL[chip])} count={counts[chip]} onClick={() => setChips(department, toggleChip(chips, chip))} />
        ))}
      </div>
    </div>
  );
}

/** Nothing on screen passes the words and chips: say so, with the way back. */
export function NoMatches({ department, floating = false }: { department: string | null; floating?: boolean }) {
  return (
    <div role="status" data-office-no-match className={cn("flex flex-col items-center gap-2 text-center", floating ? "pointer-events-auto rounded-xl border border-hairline bg-card px-4 py-3 shadow-sm" : "px-2 py-6")}>
      <p className="text-[13px] leading-[18px] text-ink-secondary">{t("office.find.noMatches")}</p>
      <button type="button" data-office-find-reset onClick={() => { setFindQuery(""); setChips(department, []); }} className="ui-button ui-button-sm touch:min-h-10">{t("office.find.reset")}</button>
    </div>
  );
}
