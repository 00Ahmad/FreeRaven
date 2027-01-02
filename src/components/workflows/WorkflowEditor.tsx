import { useCallback, useEffect, useRef, useState } from "react";
import { Flag, MessageSquareText, Play } from "lucide-react";

import { t } from "@/lib/i18n";
import { changeWorkflow, runWorkflow, showWorkflowsScreen, workflowPath, type WorkflowDetail, type WorkflowGraph } from "@/lib/workflows";
import { workflowGraphSchema, type WorkflowBox } from "../../../shared/workflows/format";
import { useLiveRead } from "../office/use-live-read";
import { Select } from "../Select";
import { TOOL_PAGE_TITLE, ToolPageActions, ToolPageHeader } from "../ToolPageShell";
import { BoxPanel } from "./BoxPanel";
import { addBox, boxHeight, canAddBox } from "./graph-edit";
import { useAgents } from "./use-agents";
import { WorkflowCanvas } from "./WorkflowCanvas";
import { WorkflowPanel } from "./WorkflowPanel";
import { scheduleLine } from "./workflow-words";

const SAVE_AFTER_MS = 700;
type SaveState = "saved" | "waiting" | "saving" | "invalid" | "failed";

const message = (cause: unknown) => cause instanceof Error && cause.message ? cause.message : t("workflows.failed");

function useGraphDraft(id: string, saved: WorkflowGraph | undefined) {
  const [draft, setDraft] = useState<WorkflowGraph | null>(null);
  const [state, setState] = useState<SaveState>("saved");
  const [problem, setProblem] = useState("");
  const waiting = useRef<WorkflowGraph | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => { if (saved && !waiting.current) setDraft(saved); }, [saved]);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const graph = waiting.current;
    if (!graph) return true;
    const shape = workflowGraphSchema.safeParse(graph);
    if (!shape.success) { setState("invalid"); setProblem(shape.error.issues[0]?.message ?? ""); return false; }
    setState("saving");
    try {
      await changeWorkflow(id, { graph });
      if (waiting.current === graph) { waiting.current = null; setState("saved"); setProblem(""); }
      return true;
    } catch (cause) {
      setState("failed");
      setProblem(message(cause));
      return false;
    }
  }, [id]);

  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => { void flushRef.current(); }, []);

  const edit = useCallback((graph: WorkflowGraph) => {
    setDraft(graph);
    waiting.current = graph;
    setState("waiting");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flushRef.current(), SAVE_AFTER_MS);
  }, []);

  return { draft, edit, flush, state, problem };
}

export function WorkflowEditor({ id }: { id: string }) {
  const live = useLiveRead<WorkflowDetail>(workflowPath(id));
  const detail = live.data;
  const agents = useAgents();
  const { draft, edit, flush, state, problem } = useGraphDraft(id, detail?.workflow.graph);
  const [selected, setSelected] = useState<string | null>(null);
  const [actionProblem, setActionProblem] = useState("");
  const [starting, setStarting] = useState(false);
  const back = () => showWorkflowsScreen({ kind: "list" });

  if (!detail || !draft) {
    return (
      <>
        <ToolPageHeader backLabel={t("workflows.title")} onBack={back}><h1 className={TOOL_PAGE_TITLE}>{t("workflows.title")}</h1></ToolPageHeader>
        <div className="flex flex-1 items-center justify-center p-6 text-[14px] text-ink-secondary" role={live.problem ? "alert" : "status"}>
          {live.problem ? t("workflows.loadFailed") : t("workflows.loading")}
        </div>
      </>
    );
  }

  const { workflow } = detail;
  const agentName = detail.agentName ?? t("workflows.noAgentName");
  const nameOf = (botId: string) => agents.find((agent) => agent.id === botId)?.name;
  const subtitleOf = (box: WorkflowBox) => box.kind === "instruction"
    ? (box.botId ? nameOf(box.botId) ?? t("workflows.panel.botRemovedShort") : agentName)
    : box.kind === "start"
      ? [box.runButton ? t("workflows.starts.button") : "", box.schedule ? scheduleLine(box.schedule) : ""].filter(Boolean).join(" · ") || t("workflows.starts.none")
      : t("workflows.kind.endHint");
  const selectedBox = draft.boxes.find((box) => box.id === selected);
  const running = detail.lastRun?.status === "running" ? detail.lastRun : undefined;
  const blocked = detail.problems.length > 0 || state === "invalid" || state === "failed";

  const add = (kind: WorkflowBox["kind"]) => {
    const right = Math.max(40, ...draft.boxes.map((box) => box.at.x + 260));
    const top = Math.min(...draft.boxes.map((box) => box.at.y), 140);
    const lowest = Math.max(top, ...draft.boxes.filter((box) => box.at.x + 260 >= right - 10).map((box) => box.at.y + boxHeight(box) + 30));
    const at = kind === "instruction" ? { x: right - 260, y: lowest } : { x: kind === "start" ? 40 : right, y: top };
    const made = addBox(draft, kind, at, {
      step: t("workflows.kind.stepStem"), start: t("workflows.kind.start"), end: t("workflows.kind.end"),
      input: t("workflows.port.inName"), output: t("workflows.port.outName"),
    });
    edit(made.graph);
    setSelected(made.id);
  };
  const run = async () => {
    setActionProblem("");
    setStarting(true);
    try {
      if (!(await flush())) return;
      const started = await runWorkflow(workflow.id);
      showWorkflowsScreen({ kind: "run", id: workflow.id, runId: started.id });
    } catch (cause) {
      setActionProblem(message(cause));
    } finally { setStarting(false); }
  };
  const setAgent = (agentId: string) => {
    setActionProblem("");
    void changeWorkflow(workflow.id, { agentId }).catch((cause) => setActionProblem(message(cause)));
  };
  const saveWords = { saved: t("workflows.save.saved"), waiting: t("workflows.save.waiting"), saving: t("workflows.save.saving"), invalid: t("workflows.save.invalid"), failed: t("workflows.save.failed") }[state];

  return (
    <>
      <ToolPageHeader backLabel={t("workflows.title")} onBack={back}>
        <h1 dir="auto" className={`${TOOL_PAGE_TITLE} min-w-0 truncate`}>{workflow.name}</h1>
        <ToolPageActions>
          <span role="status" data-workflow-save={state} className={state === "invalid" || state === "failed" ? "text-[12px] text-danger" : "text-[12px] text-ink-tertiary"} title={problem}>{saveWords}</span>
          <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
            <span className="hidden sm:inline">{t("workflows.field.agent")}</span>
            <Select size="sm" aria-label={t("workflows.field.agent")} value={detail.agentName ? workflow.agentId : ""} onChange={(event) => setAgent(event.target.value)} className="w-[180px]">
              {!detail.agentName && <option value="" disabled>{t("workflows.needsAgent")}</option>}
              {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </Select>
          </label>
          {running ? (
            <button type="button" onClick={() => showWorkflowsScreen({ kind: "run", id: workflow.id, runId: running.id })} className="ui-button ui-button-md">{t("workflows.viewRun")}</button>
          ) : (
            <button type="button" data-workflow-run="" disabled={blocked || starting} title={detail.problems[0] ?? problem} onClick={() => void run()}
              className="ui-button ui-button-md ui-button-primary inline-flex items-center gap-1.5">
              <Play size={14} aria-hidden="true" />{t("workflows.run")}
            </button>
          )}
        </ToolPageActions>
      </ToolPageHeader>
      {actionProblem && <p role="alert" className="px-4 pb-2 text-[13px] text-danger sm:px-6">{actionProblem}</p>}
      <div className="flex min-h-0 flex-1 border-t border-hairline/50">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div role="toolbar" aria-label={t("workflows.addBox")} className="absolute start-3 top-3 z-10 flex gap-1 rounded-xl border border-hairline/60 bg-card p-1 shadow-sm">
            <button type="button" data-add-box="instruction" onClick={() => add("instruction")} disabled={!canAddBox(draft, "instruction")} className="ui-button ui-button-sm ui-button-ghost inline-flex items-center gap-1.5">
              <MessageSquareText size={14} aria-hidden="true" />{t("workflows.kind.instruction")}
            </button>
            <button type="button" data-add-box="end" onClick={() => add("end")} disabled={!canAddBox(draft, "end")} className="ui-button ui-button-sm ui-button-ghost inline-flex items-center gap-1.5">
              <Flag size={14} aria-hidden="true" />{t("workflows.kind.end")}
            </button>
            {canAddBox(draft, "start") && (
              <button type="button" data-add-box="start" onClick={() => add("start")} className="ui-button ui-button-sm ui-button-ghost inline-flex items-center gap-1.5">
                <Play size={14} aria-hidden="true" />{t("workflows.kind.start")}
              </button>
            )}
          </div>
          <WorkflowCanvas graph={draft} subtitleOf={subtitleOf} selected={selected} onSelect={setSelected} onChange={edit} />
        </div>
        {selectedBox ? (
          <BoxPanel key={selectedBox.id} graph={draft} box={selectedBox} agents={agents} workflowAgentName={agentName} onChange={edit} onClose={() => setSelected(null)} />
        ) : (
          <WorkflowPanel detail={detail} onProblem={setActionProblem} />
        )}
      </div>
    </>
  );
}
