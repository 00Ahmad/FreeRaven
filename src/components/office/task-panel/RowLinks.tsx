import type { OfficeWorkRow } from "../../../../shared/office-work";
import { chooseOffice } from "@/lib/office/view-choice";
import { StatusMark } from "../StatusMark";
import { OfficeBotAvatar } from "./OfficeBotAvatar";

export function RowLink({ row, now }: { row: OfficeWorkRow; now: number }) {
  return (
    <button type="button" data-row-link={row.id} onClick={() => chooseOffice({ taskId: row.id })}
      className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-start text-[13px] leading-[18px] text-ink transition-colors duration-[120ms] hover:bg-ink/[0.06] active:bg-ink/[0.08] motion-reduce:transition-none">
      <OfficeBotAvatar row={row} size={20} />
      <span className="sr-only">{row.botName}, </span>
      <span dir="auto" title={row.task} className="min-w-0 flex-1 truncate">{row.task}</span>
      <StatusMark row={row} now={now} className="shrink-0" />
    </button>
  );
}

export function RowLinks({ rows, now }: { rows: readonly OfficeWorkRow[]; now: number }) {
  return <ul className="flex flex-col">{rows.map((row) => <li key={row.id}><RowLink row={row} now={now} /></li>)}</ul>;
}
