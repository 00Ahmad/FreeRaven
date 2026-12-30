import { Flag } from "lucide-react";

import { t } from "@/lib/i18n";
import type { GoalMapNode } from "@/lib/office/project-map-layout";
import { needsAttention } from "@/lib/office/status";
import { chooseOffice } from "@/lib/office/view-choice";
import { StatusMark } from "../office/StatusMark";
import { BLOCKING_CARD } from "./edge-look";
import { describeGoal, goalSteps } from "./map-words";
import { NodeActions } from "./NodeActions";
import { NodeButton, NodeLines } from "./NodeButton";
import { AlsoInNote, HiddenNote, NodeNotes, StuckNote } from "./NodeNotes";

export function GoalNode({ node, now, picked }: { node: GoalMapNode; now: number; picked: boolean }) {
  const { goal, lead, alsoIn, blocked, blocking, stuck } = node;
  const stuckHere = blocking === "stuck" && stuck;
  const status = blocked
    ? <span data-map-blocked className="rounded-full bg-warning/15 px-1.5 text-[11px] font-medium leading-4 text-warning">{t("office.blocked")}</span>
    : lead && needsAttention(lead, now) && <StatusMark row={lead} now={now} />;
  return (
    <NodeButton node={node} picked={picked} description={describeGoal(node)} onClick={() => chooseOffice({ taskId: goal.id })}
      className={blocking ? BLOCKING_CARD : "border-ink-tertiary/70"} {...(lead ? { actions: <NodeActions row={lead} goal={goal} /> } : {})}
      below={(
        <NodeNotes lines={(goal.hidden > 0 ? 1 : 0) + (alsoIn.length ? 1 : 0) + (stuckHere ? 1 : 0)}>
          {stuckHere && <StuckNote row={stuck} now={now} />}
          <HiddenNote hidden={goal.hidden} />
          <AlsoInNote names={alsoIn} />
        </NodeNotes>
      )}>
      <NodeLines title={goal.title} progress={`${goal.lead.name} · ${goalSteps(goal)}`} status={status}
        lead={<><Flag size={14} aria-hidden="true" className="shrink-0" /><span className="truncate">{t("office.goal")}</span></>} />
    </NodeButton>
  );
}
