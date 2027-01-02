import { useMemo, useState } from "react";
import { Square } from "lucide-react";

import { cn } from "@/lib/cn";
import { activeLocale, t } from "@/lib/i18n";
import { showWorkflowsScreen, stopWorkflowRun, workflowRunPath, type WorkflowRun } from "@/lib/workflows";
import type { WorkflowBox } from "../../../shared/workflows/format";
import { useLiveRead } from "../office/use-live-read";
import { TOOL_PAGE_TITLE, ToolPageActions, ToolPageHeader } from "../ToolPageShell";
import { useOpenWork } from "../work/use-open-work";
import { WorkflowCanvas } from "./WorkflowCanvas";
import { useAgents } from "./use-agents";
import { boxStateLabel, runStatusLabel, STATE_TONE } from "./workflow-words";

const clock = (at: number) => new Date(at).toLocaleTimeString(activeLocale(), { hour: "2-digit", minute: "2-digit" });

function BoxDetail({ run, box }: { run: WorkflowRun; box: WorkflowBox }) {
  const state = run.boxes[box.id];
  const output = box.kind === "instruction" && state?.output ? box.outputs.find((port) => port.id === state.output)?.name : undefined;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 dir="auto" className="text-[14px] font-semibold text-ink">{box.title}</h3>
        <p className={cn("text-[12px] font-medium", STATE_TONE[state?.state ?? "waiting"])}>
          {boxStateLabel(state?.state ?? "waiting")}{state && state.visits > 1 ? ` · ${t("workflows.run.visits", { count: state.visits })}` : ""}
        </p>
      </div>
      {box.kind === "instruction" && <p dir="auto" className="whitespace-pre-wrap text-[13px] text-ink-secondary">{box.instruction}</p>}
      {state?.question && (
        <div className="rounded-lg bg-ink/[0.05] p-2.5 text-[13px] text-ink">
          <p className="mb-1 text-[12px] font-medium text-warning">{t("workflows.run.asked")}</p>
          <p dir="auto" className="whitespace-pre-wrap">{state.question}</p>
        </div>
      )}
      {output && <p className="text-[12px] text-ink-secondary">{t("workflows.run.wentTo", { output })}</p>}
      {state?.result && (
        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-ink-secondary">{t("workflows.run.result")}</p>
          <p dir="auto" className="whitespace-pre-wrap text-[13px] text-ink">{state.result}</p>
        </div>
      )}
    </div>
  );
}

export function RunView({ id, runId }: { id: string; runId: string }) {
  const live = useLiveRead<{ run: WorkflowRun }>(workflowRunPath(runId));
  const run = live.data?.run;
  const agents = useAgents();
  const openWork = useOpenWork();
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const fired = useMemo(() => new Set(run?.fired.map((one) => one.lineId)), [run]);
  const states = useMemo(() => Object.fromEntries(Object.entries(run?.boxes ?? {}).map(([boxId, box]) => [boxId, box.state])), [run]);
  const back = () => showWorkflowsScreen({ kind: "edit", id });

  if (!run) {
    return (
      <>
        <ToolPageHeader backLabel={t("workflows.backToWorkflow")} onBack={back}><h1 className={TOOL_PAGE_TITLE}>{t("workflows.title")}</h1></ToolPageHeader>
        <div role={live.problem ? "alert" : "status"} className="flex flex-1 items-center justify-center p-6 text-[14px] text-ink-secondary">
          {live.problem ? t("workflows.loadFailed") : t("workflows.loading")}
        </div>
      </>
    );
  }

  const agentName = agents.find((agent) => agent.id === run.agentId)?.name ?? t("workflows.noAgentName");
  const nameOf = (botId: string) => agents.find((agent) => agent.id === botId)?.name ?? t("workflows.panel.botRemovedShort");
  const subtitleOf = (box: WorkflowBox) => box.kind === "instruction" ? (box.botId ? nameOf(box.botId) : agentName) : box.kind === "start"
    ? (run.trigger === "schedule" ? t("workflows.trigger.schedule") : t("workflows.trigger.button")) : t("workflows.kind.endHint");
  const selectedBox = run.graph.boxes.find((box) => box.id === selected);
  const stop = () => { setProblem(""); void stopWorkflowRun(run.id).catch((cause: unknown) => setProblem(cause instanceof Error ? cause.message : t("workflows.failed"))); };
  const status = run.status === "running" && Object.values(run.boxes).some((box) => box.state === "needs-you") ? t("workflows.box.state.needsYou") : runStatusLabel(run.status);

  return (
    <>
      <ToolPageHeader backLabel={t("workflows.backToWorkflow")} onBack={back}>
        <h1 dir="auto" className={`${TOOL_PAGE_TITLE} min-w-0 truncate`}>{run.workflowName}</h1>
        <span data-workflow-run-status={run.status} className={cn("text-[13px] font-medium", STATE_TONE[run.status])}>{status}</span>
        <ToolPageActions>
          <button type="button" onClick={() => openWork({ botId: run.agentId, threadId: run.threadId })} className="ui-button ui-button-md">{t("workflows.run.openChat")}</button>
          {run.status === "running" && (
            <button type="button" data-workflow-stop="" onClick={stop} className="ui-button ui-button-md inline-flex items-center gap-1.5">
              <Square size={13} aria-hidden="true" />{t("workflows.run.stop")}
            </button>
          )}
        </ToolPageActions>
      </ToolPageHeader>
      {(problem || run.reason) && (
        <p role={problem ? "alert" : undefined} className={cn("px-4 pb-2 text-[13px] sm:px-6", problem || run.status === "failed" ? "text-danger" : "text-ink-secondary")}>{problem || run.reason}</p>
      )}
      <div className="flex min-h-0 flex-1 border-t border-hairline/50">
        <WorkflowCanvas graph={run.graph} subtitleOf={subtitleOf} selected={selected} onSelect={setSelected} states={states} fired={fired} />
        <aside aria-label={t("workflows.run.details")} className="flex w-[320px] shrink-0 flex-col gap-4 overflow-y-auto border-s border-hairline/50 bg-panel p-4">
          {selectedBox ? <BoxDetail run={run} box={selectedBox} /> : (
            <section className="flex flex-col gap-2">
              <h3 className="text-[12px] font-medium text-ink-secondary">{t("workflows.run.log")}</h3>
              <ol className="flex flex-col gap-1.5">
                {run.log.toReversed().map((line, index) => (
                  <li key={`${line.at}-${index}`} className="flex gap-2 text-[13px]">
                    <span className="shrink-0 tabular-nums text-ink-tertiary">{clock(line.at)}</span>
                    <button type="button" disabled={!line.boxId} onClick={() => line.boxId && setSelected(line.boxId)} dir="auto"
                      className="min-w-0 text-start text-ink enabled:hover:underline">{line.text}</button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
