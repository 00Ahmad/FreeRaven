import { cn } from "@/lib/cn";
import { crossDepartmentEdge, departmentPairKey } from "@/lib/cross-dept-handoff";
import { flowArrow, t } from "@/lib/i18n";
import type { SpokeTone, SpokeWork } from "@/lib/office/team-map-spokes";
import { polylinePath, type TeamGeometry } from "@/lib/team-canvas-computers";
import type { HandoffLine } from "@/lib/team-canvas-handoffs";
import { teamMapLineLabel } from "@/lib/team-map";
import { HUB_LABEL, type Spoke } from "@/lib/team-canvas-hub";
import type { Bot } from "@/state/store";

const LABEL = "absolute -translate-x-1/2 -translate-y-1/2 truncate rounded-full bg-panel px-2 py-0.5 text-center text-[12px] font-medium leading-4 ring-1";
const SPOKE: Record<SpokeTone, { line: string; label: string }> = {
  idle: { line: "stroke-ink-secondary/25", label: "" },
  working: { line: "animate-link-flow stroke-success/80", label: "text-success ring-success/40" },
  waiting: { line: "stroke-ink-secondary/50", label: "text-ink-secondary ring-ink-secondary/40" },
  attention: { line: "stroke-warning/80", label: "text-warning ring-warning/40" },
  failed: { line: "stroke-danger/80", label: "text-danger ring-danger/40" },
};
const edgeState = (state: "running" | "queued") => t(state === "running" ? "canvas.edge.working" : "canvas.edge.queued");

/** The lines inside one department: its Chief's tree, and the links from bots to their computers. */
export function DepartmentLines({ geometry, busy }: { geometry: TeamGeometry; busy: (botId: string) => boolean }) {
  return (
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible" width={geometry.width} height={geometry.height}>
        {geometry.tree.map((line, index) => <path key={`tree-${index}`} d={polylinePath(line)} fill="none" strokeWidth={1.5} className="stroke-ink-secondary/25" />)}
        {geometry.links.map((link) => {
          const active = busy(link.botId);
          return <path key={`${link.botId}:${link.computerId}`} d={polylinePath(link.points)} fill="none" strokeLinecap="round" strokeLinejoin="round"
            strokeWidth={active ? 2.25 : 1.5} strokeDasharray={active ? "7 5" : undefined} data-live={active || undefined}
            className={active ? "animate-link-flow stroke-success/80" : "stroke-ink-secondary/35"} />;
        })}
      </svg>
  );
}

/** The lines between a Chief and its members, each coloured after the work it carries and, with room, named after it. */
export function SpokeLines({ spokes, workOf }: { spokes: readonly Spoke[]; workOf: (botId: string) => SpokeWork }) {
  const drawn = spokes.map((spoke) => ({ ...spoke, work: workOf(spoke.botId) }));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <svg className="absolute inset-0 overflow-visible" width={1} height={1}>
        {drawn.map(({ botId, path, work }) => <path key={botId} data-spoke={botId} data-tone={work.tone} d={path} fill="none" strokeLinecap="round"
          strokeWidth={work.tone === "idle" ? 1.5 : 2} strokeDasharray={work.tone === "working" ? "7 5" : undefined} data-live={work.tone === "working" || undefined} className={SPOKE[work.tone].line} />)}
      </svg>
      {drawn.map(({ botId, label, work }) => work.label && label && (
        <span key={botId} data-spoke-label={botId} data-live={work.tone === "working" || undefined} dir="auto" className={cn(LABEL, SPOKE[work.tone].label)} style={{ left: label.x, top: label.y, maxWidth: HUB_LABEL.width }}>
          {"task" in work.label ? work.label.task : edgeState(work.label.edge)}
        </span>
      ))}
    </div>
  );
}

/** Who hands work to whom, over every department. `linkedPairs`: departments whose own link already says it. */
export function HandoffLines({ lines, botById, linkedPairs, clipped }: { lines: readonly HandoffLine[]; botById: ReadonlyMap<string, Bot>; linkedPairs: ReadonlySet<string>; clipped: boolean }) {
  if (!lines.length) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
      <svg className="absolute left-0 top-0 overflow-visible" width={1} height={1}>
        {lines.map((line) => <path key={line.key} data-handoff-line data-state={line.state} data-live={line.state === "running" || undefined} d={line.path} fill="none" strokeLinecap="round"
          strokeWidth={line.state === "connected" ? 1.5 : 2.25} strokeDasharray={line.state === "connected" ? undefined : "7 5"}
          className={line.state === "running" ? "animate-link-flow stroke-success/80" : line.state === "queued" ? "stroke-warning/80" : "stroke-ink-secondary/35"} />)}
        {lines.map((line) => line.arrow && <path key={`${line.key}:arrow`} data-handoff-arrow data-live={line.state === "running" || undefined} d={line.arrow} className={line.state === "running" ? "fill-success/80" : "fill-warning/80"} />)}
      </svg>
      {lines.map((line) => {
        if (line.state === "connected" || !line.label) return null;
        const [sourceBotId = "", targetBotId = ""] = line.key.split(":");
        const cross = crossDepartmentEdge({ sourceBotId, targetBotId, state: line.state }, botById);
        if (cross && linkedPairs.has(departmentPairKey(cross.from, cross.to))) return null;
        const status = teamMapLineLabel(line);
        return <span key={line.key} data-handoff-label data-live={line.state === "running" || undefined} data-cross-department={cross ? "true" : undefined} style={{ left: line.label.x, top: line.label.y, maxWidth: clipped ? HUB_LABEL.width : undefined }}
          className={cn(LABEL, "whitespace-nowrap", line.state === "running" ? "text-success ring-success/30" : "text-warning ring-warning/30")}>{cross ? t("canvas.edge.between", { from: cross.from, to: cross.to, arrow: flowArrow(), status }) : status}</span>;
      })}
    </div>
  );
}
