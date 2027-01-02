import { useId } from "react";
import { Plus, Trash2, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { MAX_INSTRUCTION, MAX_PORTS, type WorkflowBox, type WorkflowGraph } from "../../../shared/workflows/format";
import { Select } from "../Select";
import { Switch } from "../SettingsPrimitives";
import { addPort, changeBox, inputsOf, outputsOf, removeBox, removePort, renamePort, type PortSide } from "./graph-edit";
import type { Agent } from "./use-agents";
import { localTimeZone, weekdayNames } from "./workflow-words";

const FIELD = "w-full rounded-lg border border-hairline/60 bg-app px-2.5 py-1.5 text-[13px] text-ink outline-none focus:border-accent";
const LABEL = "flex flex-col gap-1.5 text-[12px] font-medium text-ink-secondary";
const WEEKDAYS = [1, 2, 3, 4, 5] as const;

function Ports({ graph, box, side, onChange }: { graph: WorkflowGraph; box: WorkflowBox; side: PortSide; onChange: (graph: WorkflowGraph) => void }) {
  const ports = side === "in" ? inputsOf(box) : outputsOf(box);
  const heading = t(side === "in" ? "workflows.panel.inputs" : "workflows.panel.outputs");
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[12px] font-medium text-ink-secondary">{heading}</legend>
      {side === "out" && box.kind === "instruction" && ports.length > 1 && <p className="text-[12px] text-ink-tertiary">{t("workflows.panel.outputsHint")}</p>}
      {ports.map((port) => (
        <div key={port.id} className="flex items-center gap-1.5">
          <input value={port.name} maxLength={60} aria-label={t("workflows.panel.portName", { side: heading })}
            onChange={(event) => onChange(renamePort(graph, box.id, side, port.id, event.target.value))}
            onBlur={(event) => { if (!event.target.value.trim()) onChange(renamePort(graph, box.id, side, port.id, t(side === "in" ? "workflows.port.inName" : "workflows.port.outName"))); }}
            className={FIELD} />
          {ports.length > 1 && (
            <button type="button" aria-label={t("workflows.panel.removePort", { name: port.name })} onClick={() => onChange(removePort(graph, box.id, side, port.id))}
              className="ui-icon-button flex size-7 shrink-0 items-center justify-center text-ink-secondary"><X size={14} aria-hidden="true" /></button>
          )}
        </div>
      ))}
      {ports.length < MAX_PORTS && (
        <button type="button" onClick={() => onChange(addPort(graph, box.id, side, t(side === "in" ? "workflows.port.inName" : "workflows.port.newOut", { n: ports.length + 1 })))}
          className="ui-button ui-button-sm ui-button-ghost inline-flex items-center gap-1 self-start">
          <Plus size={14} aria-hidden="true" />{t(side === "in" ? "workflows.panel.addInput" : "workflows.panel.addOutput")}
        </button>
      )}
    </fieldset>
  );
}

const withoutSchedule = ({ schedule: _schedule, ...box }: Extract<WorkflowBox, { kind: "start" }>): WorkflowBox => box;

function Schedule({ box, set }: { box: Extract<WorkflowBox, { kind: "start" }>; set: (box: WorkflowBox) => void }) {
  const names = weekdayNames("narrow");
  const full = weekdayNames("short");
  const schedule = box.schedule;
  return (
    <div className="flex flex-col gap-2.5">
      <label className="flex items-center justify-between gap-3 text-[13px] text-ink">
        {t("workflows.panel.onSchedule")}
        <Switch checked={Boolean(schedule)} aria-label={t("workflows.panel.onSchedule")}
          onClick={() => set(schedule ? withoutSchedule(box) : { ...box, schedule: { days: [...WEEKDAYS], time: "09:00", timeZone: localTimeZone() } })} />
      </label>
      {schedule && (
        <>
          <div role="group" aria-label={t("workflows.panel.days")} className="flex gap-1">
            {names.map((name, day) => {
              const on = schedule.days.includes(day);
              return (
                <button key={day} type="button" aria-pressed={on} aria-label={full[day]} title={full[day]}
                  disabled={on && schedule.days.length === 1}
                  onClick={() => set({ ...box, schedule: { ...schedule, days: on ? schedule.days.filter((one) => one !== day) : [...schedule.days, day].sort() } })}
                  className={cn("flex size-8 items-center justify-center rounded-full text-[12px] font-medium",
                    on ? "bg-ink text-app" : "bg-ink/[0.05] text-ink-secondary hover:bg-ink/[0.09]")}>
                  {name}
                </button>
              );
            })}
          </div>
          <label className={LABEL}>
            {t("workflows.panel.time")}
            <input type="time" value={schedule.time} required onChange={(event) => { if (event.target.value) set({ ...box, schedule: { ...schedule, time: event.target.value } }); }} className={FIELD} />
          </label>
          <p className="text-[12px] text-ink-tertiary">{t("workflows.panel.timeZone", { zone: schedule.timeZone })}</p>
        </>
      )}
    </div>
  );
}

export function BoxPanel({ graph, box, agents, workflowAgentName, onChange, onClose }: {
  graph: WorkflowGraph;
  box: WorkflowBox;
  agents: readonly Agent[];
  workflowAgentName: string;
  onChange: (graph: WorkflowGraph) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const set = (next: WorkflowBox) => onChange(changeBox(graph, box.id, () => next));
  const kind = t(`workflows.kind.${box.kind}`);
  const missingBot = box.kind === "instruction" && box.botId !== "" && !agents.some((agent) => agent.id === box.botId);
  return (
    <aside aria-labelledby={titleId} data-workflow-panel={box.id} className="flex w-[320px] shrink-0 flex-col border-s border-hairline/50 bg-panel">
      <div className="flex items-center gap-2 px-4 py-3">
        <h2 id={titleId} className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{kind}</h2>
        <button type="button" aria-label={t("common.close")} onClick={onClose} className="ui-icon-button flex size-7 items-center justify-center text-ink-secondary"><X size={16} aria-hidden="true" /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        <label className={LABEL}>
          {t("workflows.panel.title")}
          <input value={box.title} maxLength={80} onChange={(event) => set({ ...box, title: event.target.value })}
            onBlur={(event) => { if (!event.target.value.trim()) set({ ...box, title: kind }); }} className={FIELD} />
        </label>
        {box.kind === "instruction" && (
          <>
            <label className={LABEL}>
              {t("workflows.panel.instruction")}
              <textarea value={box.instruction} maxLength={MAX_INSTRUCTION} rows={8} placeholder={t("workflows.panel.instructionPlaceholder")}
                data-workflow-instruction="" onChange={(event) => set({ ...box, instruction: event.target.value })} className={cn(FIELD, "resize-y leading-relaxed")} />
            </label>
            <label className={LABEL}>
              {t("workflows.panel.bot")}
              <Select aria-label={t("workflows.panel.bot")} value={missingBot ? "" : box.botId} onChange={(event) => set({ ...box, botId: event.target.value })}>
                <option value="">{t("workflows.panel.workflowAgent", { name: workflowAgentName })}</option>
                {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
              </Select>
              {missingBot && <span className="text-[12px] text-warning">{t("workflows.panel.botRemoved")}</span>}
            </label>
          </>
        )}
        {box.kind === "start" && (
          <>
            <label className="flex items-center justify-between gap-3 text-[13px] text-ink">
              {t("workflows.panel.runButton")}
              <Switch checked={box.runButton} aria-label={t("workflows.panel.runButton")} onClick={() => set({ ...box, runButton: !box.runButton })} />
            </label>
            <Schedule box={box} set={set} />
          </>
        )}
        {box.kind !== "start" && <Ports graph={graph} box={box} side="in" onChange={onChange} />}
        {box.kind !== "end" && <Ports graph={graph} box={box} side="out" onChange={onChange} />}
        <button type="button" onClick={() => { onChange(removeBox(graph, box.id)); onClose(); }}
          className="ui-button ui-button-sm ui-button-ghost mt-2 inline-flex items-center gap-1.5 self-start text-danger">
          <Trash2 size={14} aria-hidden="true" />{t("workflows.panel.removeBox")}
        </button>
      </div>
    </aside>
  );
}
