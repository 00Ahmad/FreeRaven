import { FileText, Hourglass } from "lucide-react";

import { t } from "@/lib/i18n";
import type { TaskMapNode } from "@/lib/office/project-map-layout";
import { chooseOffice } from "@/lib/office/view-choice";
import { countOf } from "../office/office-words";
import { StatusMark } from "../office/StatusMark";
import { OfficeBotAvatar } from "../office/task-panel/OfficeBotAvatar";
import { describeTask, fileName, taskSteps } from "./map-words";
import { NodeButton, NodeLines } from "./NodeButton";

function NodeFiles({ files, more }: { files: readonly string[]; more: number }) {
  if (!files.length) return null;
  return (
    <ul data-map-files aria-label={t("office.files")} className="mt-1 px-3 text-[12px] leading-5 text-ink-secondary">
      {files.map((file, index) => (
        <li key={index} title={file} className="flex h-5 min-w-0 items-center gap-1.5">
          <FileText size={14} aria-hidden="true" className="shrink-0" /><span dir="ltr" className="truncate">{fileName(file)}</span>
        </li>
      ))}
      {more > 0 && <li className="h-5 text-ink-tertiary">{t("office.more", { count: more })}</li>}
    </ul>
  );
}

export function TaskNode({ node, now, picked }: { node: TaskMapNode; now: number; picked: boolean }) {
  const { row, holding, files, moreFiles } = node;
  return (
    <NodeButton node={node} picked={picked} description={describeTask(node)} onClick={() => chooseOffice({ taskId: row.id })} below={<NodeFiles files={files} more={moreFiles} />}>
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
