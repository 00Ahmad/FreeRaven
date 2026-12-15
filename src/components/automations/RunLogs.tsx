import { Laptop } from "lucide-react";

import { runLine, type Automation } from "@/lib/automations";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { AutomationActions } from "./app-actions";
import { runLog } from "./smart-lists";

/** Every run of the automations shown, newest first; each opens the conversation it ran in. */
export function RunLogs({ automations, automationId, botName, actions }: {
  automations: readonly Automation[];
  automationId?: string;
  botName: (botId: string) => string;
  actions: AutomationActions;
}) {
  const entries = runLog(automations, automationId);
  if (entries.length === 0) return <p data-automations-logs-empty="" className="px-2 py-6 text-center text-[13px] text-ink-secondary">{t("routines.drawer.noRuns")}</p>;
  return (
    <ul data-automations-logs="" className="space-y-1">
      {entries.map(({ automation, run }) => {
        const line = runLine(run);
        return (
          <li key={run.id}>
            <button type="button" disabled={!run.threadId} onClick={() => actions.openRun(automation, run)} title={run.threadId ? t("automations.panel.open") : undefined}
              className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-raised disabled:hover:bg-transparent">
              <span className="w-24 shrink-0 truncate text-ink-secondary">{line.when}</span>
              <span className={cn("shrink-0 font-semibold", line.mark === "✓" ? "text-success" : line.mark === "✗" ? "text-danger" : "text-warning")}>{line.mark}</span>
              {run.useLentComputer && <span role="img" aria-label={t("routines.lentComputer.run")} title={t("routines.lentComputer.run")} className="flex shrink-0"><Laptop size={12} className="text-ink-secondary" aria-hidden="true" /></span>}
              <span className="min-w-0 flex-1 truncate text-ink">
                <span className="font-medium">{automation.name.trim() || botName(automation.botId)}</span>
                <span className="text-ink-secondary"> · {botName(automation.botId)} · {line.text}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
