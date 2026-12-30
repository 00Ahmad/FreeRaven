import type { SingleMapNode } from "@/lib/office/project-map-layout";
import { chooseOffice } from "@/lib/office/view-choice";
import { StatusMark } from "../office/StatusMark";
import { OfficeBotAvatar } from "../office/task-panel/OfficeBotAvatar";
import { taskSteps } from "./map-words";
import { NodeActions } from "./NodeActions";
import { NodeButton, NodeLines } from "./NodeButton";

export function SingleNode({ node, now, picked }: { node: SingleMapNode; now: number; picked: boolean }) {
  const { row } = node;
  return (
    <NodeButton node={node} picked={picked} onClick={() => chooseOffice({ taskId: row.id })} actions={<NodeActions row={row} />}>
      <NodeLines title={row.task} progress={taskSteps(row, now)} status={<StatusMark row={row} now={now} />}
        lead={<><OfficeBotAvatar row={row} size={20} /><span dir="auto" title={row.botName} className="truncate">{row.botName}</span></>} />
    </NodeButton>
  );
}
