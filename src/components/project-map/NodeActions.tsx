import { MessageSquare } from "lucide-react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { AnswerButtons } from "../office/AnswerButtons";
import { useOpenWork } from "../work/use-open-work";

/** What a card's task can be settled with from the map, and the way to its chat. */
export function NodeActions({ row, goal }: { row: OfficeWorkRow; goal?: OfficeGoal }) {
  const open = useOpenWork();
  const label = t("office.openChat");
  return (
    <>
      <AnswerButtons row={row} {...(goal ? { goal } : {})} />
      <button type="button" data-map-open-chat aria-label={label} title={label} onClick={(event) => { event.stopPropagation(); open(row); }}
        className="ui-icon-button ui-button-ghost size-6 min-h-6 p-1 touch:size-10">
        <MessageSquare size={14} aria-hidden="true" />
      </button>
    </>
  );
}
