import { useState } from "react";
import { Copy, MoreHorizontal, Pencil, Play, Plus, Trash2, UserRoundCog, Workflow as WorkflowIcon } from "lucide-react";

import { t } from "@/lib/i18n";
import {
  changeWorkflow, createWorkflow, deleteWorkflow, duplicateWorkflow, restoreWorkflow, runWorkflow, showWorkflowsScreen,
  type Workflow, type WorkflowListItem,
} from "@/lib/workflows";
import { Switch } from "../SettingsPrimitives";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";
import { AgentDialog } from "./AgentDialog";
import { agentLine, lastRunLine, startOf, startsLine } from "./workflow-words";

const message = (cause: unknown) => cause instanceof Error && cause.message ? cause.message : t("workflows.failed");

function WorkflowRow({ item, onRemove, onProblem }: { item: WorkflowListItem; onRemove: () => void; onProblem: (text: string) => void }) {
  const { workflow, problems } = item;
  const [runWith, setRunWith] = useState(false);
  const [busy, setBusy] = useState(false);
  const scheduled = Boolean(startOf(workflow)?.schedule);
  const open = () => showWorkflowsScreen({ kind: "edit", id: workflow.id });
  const run = async (agentId?: string) => {
    setBusy(true);
    try {
      const started = await runWorkflow(workflow.id, agentId);
      showWorkflowsScreen({ kind: "run", id: workflow.id, runId: started.id });
    } finally { setBusy(false); }
  };
  const running = item.lastRun?.status === "running";
  return (
    <li data-workflow-row={workflow.id} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-hairline/40 bg-card px-4 py-3">
      <button type="button" onClick={open} className="flex min-w-0 flex-1 basis-64 flex-col items-start text-start">
        <span dir="auto" className="max-w-full truncate text-[14px] font-semibold text-ink hover:underline">{workflow.name}</span>
        <span className="max-w-full truncate text-[12px] text-ink-secondary">
          <span className={item.agentName ? undefined : "text-warning"}>{agentLine(item)}</span>
          {" · "}{startsLine(workflow)}{" · "}{lastRunLine(item.lastRun)}
        </span>
        {problems.length > 0 && item.agentName && <span className="max-w-full truncate text-[12px] text-ink-tertiary">{problems[0]}</span>}
      </button>
      <div className="flex shrink-0 items-center gap-2">
        {scheduled && (
          <Switch checked={workflow.on} aria-label={t("workflows.scheduleOn", { name: workflow.name })} title={t("workflows.scheduleOnHint")}
            onClick={() => void changeWorkflow(workflow.id, { on: !workflow.on }).catch((cause) => onProblem(message(cause)))} />
        )}
        {running && item.lastRun ? (
          <button type="button" onClick={() => showWorkflowsScreen({ kind: "run", id: workflow.id, runId: item.lastRun!.id })} className="ui-button ui-button-sm">
            {t("workflows.viewRun")}
          </button>
        ) : (
          <button type="button" data-workflow-run="" disabled={busy || problems.length > 0} title={problems[0]}
            onClick={() => void run().catch((cause) => onProblem(message(cause)))} className="ui-button ui-button-sm inline-flex items-center gap-1.5">
            <Play size={14} aria-hidden="true" />{t("workflows.run")}
          </button>
        )}
        <SidebarPopoverMenu
          ariaLabel={t("workflows.menu", { name: workflow.name })}
          triggerLabel={t("workflows.menu", { name: workflow.name })}
          placement="below"
          align="end"
          renderTrigger={() => (
            <span className="ui-icon-button flex size-7 items-center justify-center text-ink-secondary hover:bg-raised hover:text-ink">
              <MoreHorizontal size={16} aria-hidden="true" />
            </span>
          )}
          items={[
            { key: "edit", label: t("workflows.edit"), icon: <Pencil size={16} />, onSelect: open },
            { key: "duplicate", label: t("workflows.duplicate"), icon: <Copy size={16} />, onSelect: () => void duplicateWorkflow(workflow.id).catch((cause) => onProblem(message(cause))) },
            ...((item.agentName ? problems : problems.slice(1)).length === 0 && !running
              ? [{ key: "run-with", label: t("workflows.runWith"), icon: <UserRoundCog size={16} />, onSelect: () => setRunWith(true) }] : []),
            { key: "delete", label: t("common.delete"), icon: <Trash2 size={16} />, separatorBefore: true, onSelect: onRemove },
          ]}
        />
      </div>
      {runWith && (
        <AgentDialog title={t("workflows.runWithTitle", { name: workflow.name })} confirm={t("workflows.run")} initialAgentId={workflow.agentId}
          onConfirm={({ agentId }) => run(agentId)} onClose={() => setRunWith(false)} />
      )}
    </li>
  );
}

export function WorkflowList({ items, failed, retry }: { items: WorkflowListItem[] | null; failed: boolean; retry: () => void }) {
  const [creating, setCreating] = useState(false);
  const [removed, setRemoved] = useState<Workflow | null>(null);
  const [problem, setProblem] = useState("");
  const remove = async (workflow: Workflow) => {
    setProblem("");
    try { setRemoved(await deleteWorkflow(workflow.id)); } catch (cause) { setProblem(message(cause)); }
  };
  const undo = async () => {
    if (!removed) return;
    try { await restoreWorkflow(removed); setRemoved(null); } catch (cause) { setProblem(message(cause)); }
  };
  const create = async ({ name, agentId }: { name: string; agentId: string }) => {
    const workflow = await createWorkflow(name, agentId);
    showWorkflowsScreen({ kind: "edit", id: workflow.id });
  };
  const newButton = (
    <button type="button" data-workflow-new="" onClick={() => setCreating(true)} className="ui-button ui-button-md ui-button-primary inline-flex items-center gap-1.5">
      <Plus size={16} aria-hidden="true" />{t("workflows.new")}
    </button>
  );
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" data-workflows={items ? items.length : "loading"}>
      <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        {removed && (
          <div role="status" className="mb-3 flex items-center gap-2 rounded-xl bg-card px-3.5 py-2.5 text-[13px] text-ink-secondary">
            <span className="min-w-0 flex-1 truncate">{t("workflows.removed", { name: removed.name })}</span>
            <button type="button" onClick={() => void undo()} className="shrink-0 rounded-md px-1.5 py-0.5 font-medium text-accent-text hover:bg-ink/[0.06]">{t("common.undo")}</button>
          </div>
        )}
        {problem && <p role="alert" className="mb-3 text-[13px] text-danger">{problem}</p>}
        {failed && !items ? (
          <section role="alert" className="px-6 py-16 text-center">
            <p className="text-[14px] text-ink-secondary">{t("workflows.loadFailed")}</p>
            <button type="button" className="ui-button mt-4" onClick={retry}>{t("common.tryAgain")}</button>
          </section>
        ) : items && items.length === 0 ? (
          <section className="flex flex-col items-center px-6 py-16 text-center">
            <WorkflowIcon size={32} aria-hidden="true" className="text-ink-tertiary" />
            <h2 className="mt-4 text-[17px] font-semibold text-ink">{t("workflows.empty.title")}</h2>
            <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-ink-secondary">{t("workflows.empty.body")}</p>
            <div className="mt-5">{newButton}</div>
          </section>
        ) : items ? (
          <>
            <div className="mb-4 flex justify-end">{newButton}</div>
            <ul aria-label={t("workflows.title")} className="flex flex-col gap-2.5">
              {items.map((item) => <WorkflowRow key={item.workflow.id} item={item} onRemove={() => void remove(item.workflow)} onProblem={setProblem} />)}
            </ul>
          </>
        ) : null}
      </div>
      {creating && <AgentDialog named title={t("workflows.new")} confirm={t("workflows.create")} onConfirm={create} onClose={() => setCreating(false)} />}
    </div>
  );
}
