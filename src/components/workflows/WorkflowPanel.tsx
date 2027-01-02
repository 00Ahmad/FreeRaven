import { useState } from "react";

import { cn } from "@/lib/cn";
import { activeLocale, t } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { changeWorkflow, showWorkflowsScreen, type WorkflowDetail } from "@/lib/workflows";
import { Switch } from "../SettingsPrimitives";
import { runStatusLabel, startOf, startsLine, STATE_TONE } from "./workflow-words";

const FIELD = "w-full rounded-lg border border-hairline/60 bg-app px-2.5 py-1.5 text-[13px] text-ink outline-none focus:border-accent";

export function WorkflowPanel({ detail, onProblem }: { detail: WorkflowDetail; onProblem: (text: string) => void }) {
  const { workflow, problems, runs } = detail;
  const [name, setName] = useState(workflow.name);
  const rename = () => {
    const next = name.trim();
    if (!next) { setName(workflow.name); return; }
    if (next !== workflow.name) void changeWorkflow(workflow.id, { name: next }).catch((cause: unknown) => onProblem(cause instanceof Error ? cause.message : t("workflows.failed")));
  };
  const scheduled = Boolean(startOf(workflow)?.schedule);
  return (
    <aside aria-label={t("workflows.panel.workflow")} data-workflow-panel="workflow" className="flex w-[320px] shrink-0 flex-col gap-5 overflow-y-auto border-s border-hairline/50 bg-panel p-4">
      <label className="flex flex-col gap-1.5 text-[12px] font-medium text-ink-secondary">
        {t("workflows.field.name")}
        <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} onBlur={rename}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} className={FIELD} />
      </label>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-[12px] font-medium text-ink-secondary">{t("workflows.panel.starts")}</h3>
        <p className="text-[13px] text-ink">{startsLine(workflow)}</p>
        {scheduled && (
          <label className="flex items-center justify-between gap-3 text-[13px] text-ink">
            {t("workflows.panel.scheduleOn")}
            <Switch checked={workflow.on} aria-label={t("workflows.panel.scheduleOn")}
              onClick={() => void changeWorkflow(workflow.id, { on: !workflow.on }).catch(() => onProblem(t("workflows.failed")))} />
          </label>
        )}
        <p className="text-[12px] text-ink-tertiary">{t("workflows.panel.startsHint")}</p>
      </section>
      {problems.length > 0 && (
        <section className="flex flex-col gap-1.5" data-workflow-problems="">
          <h3 className="text-[12px] font-medium text-ink-secondary">{t("workflows.panel.beforeRun")}</h3>
          <ul className="flex list-disc flex-col gap-1 ps-4 text-[13px] text-ink">
            {problems.map((problem) => <li key={problem}>{problem}</li>)}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-1.5">
        <h3 className="text-[12px] font-medium text-ink-secondary">{t("workflows.panel.runs")}</h3>
        {runs.length === 0 ? <p className="text-[13px] text-ink-tertiary">{t("workflows.lastRun.never")}</p> : (
          <ul className="flex flex-col">
            {runs.slice(0, 10).map((run) => (
              <li key={run.id}>
                <button type="button" onClick={() => showWorkflowsScreen({ kind: "run", id: workflow.id, runId: run.id })}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] hover:bg-ink/[0.05]">
                  <span className={cn("shrink-0 font-medium", STATE_TONE[run.status])}>{runStatusLabel(run.status)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-secondary">
                    {run.trigger === "schedule" ? t("workflows.trigger.schedule") : t("workflows.trigger.button")}
                  </span>
                  <span className="shrink-0 text-[12px] tabular-nums text-ink-tertiary">{localizedRelativeTime(run.startedAt, activeLocale())}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
