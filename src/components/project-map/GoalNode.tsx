import { Flag } from "lucide-react";

import { t } from "@/lib/i18n";
import type { GoalMapNode } from "@/lib/office/project-map-layout";
import { needsAttention } from "@/lib/office/status";
import { chooseOffice } from "@/lib/office/view-choice";
import { StatusMark } from "../office/StatusMark";
import { describeGoal, goalSteps, hiddenLine } from "./map-words";
import { NodeButton, NodeLines } from "./NodeButton";

export function GoalNode({ node, now, picked }: { node: GoalMapNode; now: number; picked: boolean }) {
  const { goal, lead } = node;
  const hidden = hiddenLine(goal.hidden);
  return (
    <NodeButton node={node} picked={picked} description={describeGoal(node)} onClick={() => chooseOffice({ taskId: goal.id })} className="border-ink-tertiary/70"
      below={hidden && <p data-map-hidden title={hidden} className="mt-1 h-5 truncate px-3 text-[12px] leading-5 text-ink-tertiary">{hidden}</p>}>
      <NodeLines title={goal.title} progress={`${goal.lead.name} · ${goalSteps(goal)}`} status={lead && needsAttention(lead, now) && <StatusMark row={lead} now={now} />}
        lead={<><Flag size={14} aria-hidden="true" className="shrink-0" /><span className="truncate">{t("office.goal")}</span></>} />
    </NodeButton>
  );
}
