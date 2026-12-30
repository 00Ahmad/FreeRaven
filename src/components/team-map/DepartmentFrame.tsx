import type { KeyboardEvent, ReactNode } from "react";
import { GripVertical, Info, Monitor } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { computerStateLabel } from "@/lib/office/computer-state";
import { HEADER_HEIGHT, type Point, type Tile } from "@/lib/team-canvas";
import { teamMapBotCount, type TeamMapSection } from "@/lib/team-map";
import { iconButton } from "./icon-button";

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export interface DepartmentFrameProps {
  section: TeamMapSection;
  tile: Tile;
  /** Among other departments: dragged by its header, moved with the arrow keys, and shown alone by its name. */
  arrange?: { ready: boolean; onNudge: (to: Point) => void; onShowOnly: () => void };
  computer?: { name: string; state?: string };
  onComputer?: () => void;
  onInfo?: (key: string, name: string) => void;
  /** Said above the frame while something is held over it. */
  dropHint: string | null;
  children: ReactNode;
}

function ArrangeableName({ section, tile, arrange }: { section: TeamMapSection; tile: Tile; arrange: NonNullable<DepartmentFrameProps["arrange"]> }) {
  const nudge = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    if (!arrow || !arrange.ready) return;
    event.preventDefault(); event.stopPropagation();
    const step = event.shiftKey ? 40 : 10;
    arrange.onNudge({ x: tile.x + arrow[0] * step, y: tile.y + arrow[1] * step });
  };
  return (
    <>
      <h2 className="min-w-0 shrink">
        <button type="button" data-arrange-team={section.key} data-show-department={section.key} title={t("office.department.showOnly", { name: section.name })}
          onClick={arrange.onShowOnly} onKeyDown={nudge}
          className="block max-w-full truncate rounded-md py-2 text-start text-[13px] font-semibold leading-[18px] tracking-tight hover:underline focus-visible:outline-2 focus-visible:outline-accent">{section.name}</button>
      </h2>
      <BotCount section={section} />
      <button type="button" data-arrange-team={section.key} disabled={!arrange.ready} aria-label={t("canvas.arrange", { name: section.name })} title={t("canvas.arrangeHint")} onKeyDown={nudge}
        className="group/arrange flex h-9 min-w-4 flex-1 cursor-grab items-center rounded-md text-ink-tertiary active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent">
        <GripVertical size={14} aria-hidden="true" className="opacity-0 transition-opacity motion-reduce:transition-none group-hover/arrange:opacity-100 group-focus-within/arrange:opacity-100 touch:opacity-100" />
      </button>
    </>
  );
}

const BotCount = ({ section }: { section: TeamMapSection }) => (
  <span data-department-count className="shrink-0 whitespace-nowrap text-[12px] leading-4 tabular-nums text-ink-secondary">{teamMapBotCount(section.chiefs.length + section.members.length)}</span>
);

function computerTitle(computer: { name: string; state?: string }): string {
  const state = computer.state ? computerStateLabel(computer.state) : undefined;
  return state ? `${computer.name} · ${state}` : computer.name;
}

export function DepartmentFrame({ section, tile, arrange, computer, onComputer, onInfo, dropHint, children }: DepartmentFrameProps) {
  const manage = t("canvas.manageTeam", { name: section.name });
  return (
    <section data-team-key={section.key} aria-label={t("canvas.teamRegion", { name: section.name })}
      className={cn("absolute rounded-2xl border bg-panel/90 shadow-sm", dropHint ? "border-accent ring-2 ring-accent/25" : "border-hairline/50")}
      style={{ left: tile.x, top: tile.y, width: tile.width, height: tile.height }}>
      <header className="flex items-center gap-2 px-5" style={{ height: HEADER_HEIGHT }}>
        {arrange ? <ArrangeableName section={section} tile={tile} arrange={arrange} /> : <>
          <h2 className="min-w-0 truncate text-[13px] font-semibold leading-[18px] tracking-tight" title={section.name}>{section.name}</h2>
          <BotCount section={section} />
          <span className="flex-1" />
        </>}
        {computer && <button type="button" aria-label={t("canvas.teamComputer", { team: section.name, name: computer.name })} title={computerTitle(computer)}
          disabled={!onComputer} onClick={onComputer}
          className="flex min-w-0 max-w-[120px] shrink items-center gap-1.5 rounded-md px-1.5 py-2 text-[12px] leading-4 text-ink-secondary hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none">
          <Monitor size={14} aria-hidden="true" className="shrink-0" /><span className="truncate">{computer.name}</span>
        </button>}
        {onInfo && <button type="button" data-department-info-open={section.key} onClick={() => onInfo(section.key, section.name)} aria-label={manage} title={manage} aria-haspopup="dialog" className={iconButton}><Info size={16} aria-hidden="true" /></button>}
      </header>
      {dropHint && <div className="pointer-events-none absolute -top-7 start-2 z-30 max-w-[calc(100%-16px)] truncate rounded-md bg-accent px-2 py-1 text-[12px] leading-4 text-accent-ink shadow-sm">{dropHint}</div>}
      {children}
    </section>
  );
}
