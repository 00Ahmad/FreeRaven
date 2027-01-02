import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Flag, MessageSquareText, Play, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { WorkflowBox, WorkflowGraph } from "../../../shared/workflows/format";
import type { WorkflowBoxState } from "../../../shared/workflows/run";
import {
  BOX_HEAD, BOX_WIDTH, PORT_ROW, boxHeight, connect, inputsOf, loopBackLines, moveBox, outputsOf, portPoint, removeBox, removeLine,
  type Point, type PortRef,
} from "./graph-edit";
import { boxStateLabel, STATE_TONE } from "./workflow-words";

const MARGIN = 240;
const CLICK_SLOP = 4;
const ICONS = { start: Play, instruction: MessageSquareText, end: Flag } as const;

export const lineSelection = (id: string) => `line:${id}`;

function curve(from: Point, to: Point): string {
  const reach = Math.max(60, Math.abs(to.x - from.x) / 2);
  return `M ${from.x} ${from.y} C ${from.x + reach} ${from.y}, ${to.x - reach} ${to.y}, ${to.x} ${to.y}`;
}

interface Draft { from: PortRef; at: Point; down: Point; dragging: boolean }

export interface WorkflowCanvasProps {
  graph: WorkflowGraph;
  subtitleOf: (box: WorkflowBox) => string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange?: (graph: WorkflowGraph) => void;
  states?: Record<string, WorkflowBoxState>;
  fired?: ReadonlySet<string>;
}

export function WorkflowCanvas({ graph, subtitleOf, selected, onSelect, onChange, states, fired }: WorkflowCanvasProps) {
  const editable = Boolean(onChange);
  const area = useRef<HTMLDivElement>(null);
  const latest = useRef(graph);
  latest.current = graph;
  const moving = useRef<{ id: string; start: Point; at: Point } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const loops = useMemo(() => loopBackLines(graph), [graph]);
  const boxes = useMemo(() => new Map(graph.boxes.map((box) => [box.id, box])), [graph]);
  const width = Math.max(0, ...graph.boxes.map((box) => box.at.x + BOX_WIDTH)) + MARGIN;
  const height = Math.max(0, ...graph.boxes.map((box) => box.at.y + boxHeight(box))) + MARGIN;

  const pointIn = (event: { clientX: number; clientY: number }): Point => {
    const rect = area.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };
  const join = (to: PortRef) => {
    if (!draft || !onChange) return;
    onChange(connect(latest.current, draft.from, to));
    setDraft(null);
  };

  const startMove = (event: PointerEvent, box: WorkflowBox) => {
    onSelect(box.id);
    if (!editable || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    moving.current = { id: box.id, start: { x: event.clientX, y: event.clientY }, at: box.at };
  };
  const move = (event: PointerEvent) => {
    const drag = moving.current;
    if (!drag || !onChange) return;
    const at = { x: Math.max(0, drag.at.x + event.clientX - drag.start.x), y: Math.max(0, drag.at.y + event.clientY - drag.start.y) };
    onChange(moveBox(latest.current, drag.id, at));
  };

  const startLine = (event: PointerEvent, from: PortRef) => {
    if (!editable || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = pointIn(event);
    setDraft({ from, at, down: at, dragging: true });
  };
  const endLine = (event: PointerEvent) => {
    if (!draft?.dragging) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-port-in]");
    if (target?.dataset.box && target.dataset.port) return join({ box: target.dataset.box, port: target.dataset.port });
    const moved = Math.hypot(draft.at.x - draft.down.x, draft.at.y - draft.down.y) > CLICK_SLOP;
    setDraft(moved ? null : { ...draft, dragging: false });
  };

  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape" && draft) { event.preventDefault(); setDraft(null); return; }
    if (!onChange || !selected || (event.key !== "Delete" && event.key !== "Backspace")) return;
    if ((event.target as HTMLElement).closest("input, textarea, [contenteditable]")) return;
    event.preventDefault();
    onChange(selected.startsWith("line:") ? removeLine(latest.current, selected.slice(5)) : removeBox(latest.current, selected));
    onSelect(null);
  };

  const draftFrom = draft ? boxes.get(draft.from.box) : undefined;
  return (
    <div className="relative min-h-0 flex-1 overflow-auto bg-app" onKeyDown={keys} data-workflow-canvas={editable ? "edit" : "run"}>
      <div ref={area} className="relative min-h-full min-w-full" style={{ width, height }}
        onPointerDown={(event) => { if (event.target === event.currentTarget) { onSelect(null); setDraft(null); } }}
        onPointerMove={(event) => { if (draft) setDraft({ ...draft, at: pointIn(event) }); }}>
        <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          {graph.lines.map((line) => {
            const from = boxes.get(line.from.box);
            const to = boxes.get(line.to.box);
            if (!from || !to) return null;
            const path = curve(portPoint(from, "out", line.from.port), portPoint(to, "in", line.to.port));
            const chosen = selected === lineSelection(line.id);
            return (
              <g key={line.id} data-workflow-line={line.id} data-loop={loops.has(line.id) || undefined}>
                <path d={path} fill="none" stroke="transparent" strokeWidth={14} className={cn(editable && "cursor-pointer")} style={editable ? { pointerEvents: "stroke" } : undefined}
                  onPointerDown={(event) => { event.stopPropagation(); onSelect(lineSelection(line.id)); }} />
                <path d={path} fill="none" stroke="currentColor" strokeWidth={chosen ? 2.5 : 1.75} strokeDasharray={loops.has(line.id) ? "6 5" : undefined}
                  className={cn(chosen ? "text-accent" : fired?.has(line.id) ? "text-success" : "text-ink/30")} />
              </g>
            );
          })}
          {draft && draftFrom && <path d={curve(portPoint(draftFrom, "out", draft.from.port), draft.at)} fill="none" stroke="currentColor" strokeWidth={1.75} className="text-accent" />}
        </svg>
        {editable && selected?.startsWith("line:") && (() => {
          const line = graph.lines.find((one) => lineSelection(one.id) === selected);
          const from = line && boxes.get(line.from.box);
          const to = line && boxes.get(line.to.box);
          if (!line || !from || !to || !onChange) return null;
          const a = portPoint(from, "out", line.from.port);
          const b = portPoint(to, "in", line.to.port);
          return (
            <button type="button" aria-label={t("workflows.line.remove")} title={t("workflows.line.remove")}
              onClick={() => { onChange(removeLine(latest.current, line.id)); onSelect(null); }}
              className="ui-icon-button absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-hairline/60 bg-card text-ink-secondary"
              style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }}>
              <X size={13} aria-hidden="true" />
            </button>
          );
        })()}
        {graph.boxes.map((box) => {
          const Icon = ICONS[box.kind];
          const state = states?.[box.id];
          const chosen = selected === box.id;
          const rows = Math.max(inputsOf(box).length, outputsOf(box).length, 1);
          return (
            <section key={box.id} data-workflow-box={box.id} data-kind={box.kind} data-state={state}
              aria-label={box.title}
              className={cn("absolute flex flex-col rounded-xl border bg-card shadow-sm", chosen ? "border-accent ring-1 ring-accent" : "border-hairline/60",
                state === "running" && "ring-2 ring-accent/60")}
              style={{ left: box.at.x, top: box.at.y, width: BOX_WIDTH, height: boxHeight(box) }}>
              <button type="button" onPointerDown={(event) => startMove(event, box)} onPointerMove={move}
                onPointerUp={() => { moving.current = null; }} onClick={() => onSelect(box.id)}
                className={cn("flex min-w-0 items-start gap-2 px-3 pt-2 text-start", editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
                style={{ height: BOX_HEAD, touchAction: "none" }}>
                <Icon size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-secondary" />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-[13px] font-semibold leading-[18px] text-ink">{box.title}</span>
                  <span className="block truncate text-[11px] leading-[14px] text-ink-tertiary">{subtitleOf(box)}</span>
                </span>
                {state && <span className={cn("shrink-0 text-[11px] font-medium leading-[18px]", STATE_TONE[state])}>{boxStateLabel(state)}</span>}
              </button>
              {Array.from({ length: rows }, (_, index) => {
                const input = inputsOf(box)[index];
                const output = outputsOf(box)[index];
                return (
                  <div key={index} className="flex items-center justify-between gap-2 px-3 text-[11px] text-ink-secondary" style={{ height: PORT_ROW }}>
                    <span className="min-w-0 truncate">{input?.name}</span>
                    <span className="min-w-0 truncate text-end">{output?.name}</span>
                  </div>
                );
              })}
              {inputsOf(box).map((port, index) => (
                <button key={`in-${port.id}`} type="button" data-port-in="" data-box={box.id} data-port={port.id} disabled={!editable}
                  aria-label={t("workflows.port.in", { box: box.title, port: port.name })}
                  onClick={() => join({ box: box.id, port: port.id })}
                  className="absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full disabled:cursor-default"
                  style={{ left: 0, top: BOX_HEAD + index * PORT_ROW + PORT_ROW / 2 }}>
                  <span className={cn("size-3 rounded-full border-2 bg-app", draft ? "border-accent" : "border-ink/40")} />
                </button>
              ))}
              {outputsOf(box).map((port, index) => {
                const from = { box: box.id, port: port.id };
                const origin = portPoint(box, "out", port.id);
                const pending = draft?.from.box === box.id && draft.from.port === port.id;
                return (
                  <button key={`out-${port.id}`} type="button" data-port-out="" data-box={box.id} data-port={port.id} disabled={!editable}
                    aria-label={t("workflows.port.out", { box: box.title, port: port.name })} aria-pressed={editable ? pending : undefined}
                    onPointerDown={(event) => startLine(event, from)}
                    onPointerUp={endLine}
                    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setDraft(pending ? null : { from, at: origin, down: origin, dragging: false }); } }}
                    className="absolute flex size-5 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full disabled:cursor-default"
                    style={{ right: 0, top: BOX_HEAD + index * PORT_ROW + PORT_ROW / 2 }}>
                    <span className={cn("size-3 rounded-full border-2", pending ? "border-accent bg-accent" : "border-ink/40 bg-card")} />
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
