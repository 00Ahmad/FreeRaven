import { cn } from "@/lib/cn";
import { departmentPairKey, type CrossDeptHandoffSummary } from "@/lib/cross-dept-handoff";
import { flowArrow, t } from "@/lib/i18n";
import type { DepartmentLinkLine } from "@/lib/team-canvas-dept-links";

type LiveLinks = ReadonlyMap<string, CrossDeptHandoffSummary>;

/** The dashed connectors between linked departments on the Team Map. */
export function TeamCanvasDeptLinks({ lines, live }: { lines: readonly DepartmentLinkLine[]; live?: LiveLinks }) {
  if (lines.length === 0) return null;
  return (
    <div aria-hidden data-dept-links className="pointer-events-none absolute left-0 top-0">
      <svg className="absolute left-0 top-0 overflow-visible" width={1} height={1}>
        {lines.map((line) => {
          const active = live?.get(departmentPairKey(line.from, line.to))?.state;
          const strokeClass = active === "running"
            ? "animate-link-flow stroke-success/80"
            : active === "queued"
              ? "stroke-warning/80"
              : "stroke-accent/45";
          const dotClass = active === "running"
            ? "fill-success"
            : active === "queued"
              ? "fill-warning"
              : "fill-accent/65";
          return (
            <g
              key={line.key}
              data-dept-link={`${line.from}:${line.to}`}
              data-dept-link-mode={line.mode}
              data-dept-link-active={active}
              data-live={active === "running" || undefined}
            >
              <title>
                {t(line.mode === "chiefs" ? "team.coordination.linkChiefs" : "team.coordination.linkAll", {
                  from: line.from,
                  to: line.to,
                })}
              </title>
              <path
                d={line.path}
                fill="none"
                strokeLinecap="round"
                strokeWidth={active ? 2.25 : 1.75}
                strokeDasharray="6 5"
                className={strokeClass}
              />
              <circle cx={line.start.x} cy={line.start.y} r={3.5} className={dotClass} />
              <circle cx={line.end.x} cy={line.end.y} r={3.5} className={dotClass} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function deptLinkLabel(line: Pick<DepartmentLinkLine, "from" | "to" | "mode">, live?: LiveLinks): string {
  const handoff = live?.get(departmentPairKey(line.from, line.to));
  return handoff
    ? t("canvas.edge.between", { from: handoff.from, to: handoff.to, arrow: flowArrow(), status: t(handoff.state === "running" ? "canvas.edge.working" : "canvas.edge.queued") })
    : t(line.mode === "chiefs" ? "team.coordination.badgeChiefs" : "team.coordination.badgeAll");
}

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/u;

/** About how much room a label takes on the map: 11px text, a full-width character counting as one em, its padding
 * and, while live, its dot. */
export const deptLinkLabelSize = (label: string, live: boolean) => ({
  width: [...label].reduce((sum, char) => sum + (WIDE.test(char) ? 11 : 6.3), 0) + 18 + (live ? 12 : 0), height: 20,
});

/** One label per department link: how the two are linked, or which way work is going while a handoff is live. Drawn
 * above every line on the map, so a connector passes under it rather than through it. */
export function TeamCanvasDeptLinkLabels({ lines, live }: { lines: readonly DepartmentLinkLine[]; live?: LiveLinks }) {
  if (lines.length === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute left-0 top-0">
      {lines.map((line) => {
        const handoff = live?.get(departmentPairKey(line.from, line.to));
        const label = deptLinkLabel(line, live);
        return (
          <span
            key={line.key}
            data-dept-link-badge={`${line.from}:${line.to}`}
            data-dept-link-active={handoff?.state}
            data-live={handoff?.state === "running" || undefined}
            style={{ left: line.label.x, top: line.label.y }}
            className={cn(
              "absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border bg-panel px-2 py-0.5 text-[11px] font-medium shadow-xs",
              handoff?.state === "running"
                ? "border-success/35 text-success"
                : handoff?.state === "queued"
                  ? "border-warning/35 text-warning"
                  : "border-accent/25 text-accent-text",
            )}
          >
            {handoff && (
              <span
                aria-hidden="true"
                className={cn("size-1.5 rounded-full", handoff.state === "running" ? "animate-pulse bg-success motion-reduce:animate-none" : "bg-warning")}
              />
            )}
            {label}
          </span>
        );
      })}
    </div>
  );
}
