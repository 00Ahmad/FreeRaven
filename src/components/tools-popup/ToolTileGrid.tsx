import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from "react";

import { cn } from "@/lib/cn";

import { nextTileIndex, TOOL_COLUMNS } from "./tool-tiles";
import type { ToolTileEntry } from "./use-tool-tiles";

const tilesIn = (grid: HTMLElement) => [...grid.querySelectorAll<HTMLElement>('[role="menuitem"]')];

export function moveTileFocus(event: ReactKeyboardEvent<HTMLElement>, grid: HTMLElement): void {
  const tiles = tilesIn(grid);
  const rtl = typeof getComputedStyle === "function" && getComputedStyle(grid).direction === "rtl";
  const next = nextTileIndex({ key: event.key, shift: event.shiftKey }, tiles.indexOf(document.activeElement as HTMLElement), tiles.length, TOOL_COLUMNS, rtl);
  if (next === null) return;
  event.preventDefault();
  tiles[next]?.focus();
}

export function focusFirstTile(grid: HTMLElement | null): void {
  if (grid) tilesIn(grid)[0]?.focus();
}

function ToolTile({ entry, onChoose }: { entry: ToolTileEntry; onChoose: (entry: ToolTileEntry) => void }) {
  const { Icon, fill, label, active, attention, tourId, key } = entry;
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-sidebar-nav={key}
      data-tour={tourId}
      aria-current={active ? "page" : undefined}
      title={label}
      onClick={() => onChoose(entry)}
      className={cn(
        "flex w-[76px] min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 pb-1.5 pt-2 outline-none focus-visible:bg-menu-hover",
        active ? "bg-menu-active" : "hover:bg-menu-hover",
      )}
    >
      <span className={cn("relative grid size-12 place-items-center rounded-[11px] text-(--tile-ink)", fill)}>
        <Icon size={24} aria-hidden="true" />
        {attention && <span data-testid="routines-attention" aria-hidden="true" className="absolute -end-0.5 -top-0.5 size-3 rounded-full bg-danger ring-2 ring-menu" />}
      </span>
      <span className="w-full truncate text-center text-[11px] leading-[14px] text-ink">{label}</span>
    </button>
  );
}

export function ToolTileGrid({ entries, gridRef, onChoose }: {
  entries: ToolTileEntry[];
  gridRef: RefObject<HTMLDivElement | null>;
  onChoose: (entry: ToolTileEntry) => void;
}) {
  return (
    <div ref={gridRef} role="none" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${TOOL_COLUMNS}, auto)` }}>
      {entries.map((entry) => <ToolTile key={entry.key} entry={entry} onChoose={onChoose} />)}
    </div>
  );
}
