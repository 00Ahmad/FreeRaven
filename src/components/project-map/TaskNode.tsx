import { Hourglass } from "lucide-react";

import type { TaskMapNode } from "@/lib/office/project-map-layout";
import { chooseOffice } from "@/lib/office/view-choice";
import { countOf } from "../office/office-words";
import { StatusMark } from "../office/StatusMark";
import { OfficeBotAvatar } from "../office/task-panel/OfficeBotAvatar";
import { BLOCKING_CARD } from "./edge-look";
import { describeTask, taskSteps } from "./map-words";
import { NodeActions } from "./NodeActions";
import { NodeButton, NodeLines } from "./NodeButton";
import { FileNotes, NodeNotes, StuckNote } from "./NodeNotes";

export function TaskNode({ node, now, picked }: { node: TaskMapNode; now: number; picked: boolean }) {
  const { row, goal, holding, files, moreFiles, blocking } = node;
  const stuck = blocking === "stuck";
  return (
    <NodeButton node={node} picked={picked} description={describeTask(node)} onClick={() => chooseOffice({ taskId: row.id })}
      className={blocking && BLOCKING_CARD} actions={<NodeActions row={row} goal={goal} />}
      below={(
        <NodeNotes lines={(stuck ? 1 : 0) + files.length + (moreFiles > 0 ? 1 : 0)}>
          {stuck && <StuckNote row={row} now={now} />}
          <FileNotes row={row} files={files} more={moreFiles} />
        </NodeNotes>
      )}>
      <NodeLines title={row.task} progress={taskSteps(row, now)} status={<StatusMark row={row} now={now} />}
        lead={<><OfficeBotAvatar row={row} size={20} /><span dir="auto" title={row.botName} className="truncate">{row.botName}</span></>}>
        {holding > 0 && (
          <span data-holding={holding} className="mt-1 flex h-4 shrink-0 items-center gap-1.5 text-[12px] leading-4 text-warning">
            <Hourglass size={14} aria-hidden="true" className="shrink-0" /><span className="truncate">{countOf("holding", holding)}</span>
          </span>
        )}
      </NodeLines>
    </NodeButton>
  );
}
