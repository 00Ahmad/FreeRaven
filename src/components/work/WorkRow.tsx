import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { workRowAction } from "@/lib/office-work";
import { AnswerButtons } from "../office/AnswerButtons";
import { StatusMark } from "../office/StatusMark";
import { HoldingUp } from "./HoldingUp";
import { ABOVE_DETAILS, OpenDetails } from "./OpenDetails";
import { rowLine } from "./row-line";
import { RowProgress } from "./RowProgress";
import { useOpenWork } from "./use-open-work";
import { WorkAvatar } from "./WorkAvatar";

export const ROW_COLUMNS = "grid grid-cols-[minmax(0,1fr)_92px_auto] items-center gap-x-3 gap-y-1.5 px-2 @min-[660px]/work:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_104px_72px] @min-[900px]/work:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_124px_62px_116px_72px] @min-[900px]/work:gap-x-3.5";
export const WIDEST_ONLY = "hidden @min-[900px]/work:block";

export function WorkRow({ row, goal, now, open, otherDepartment }: {
  row: OfficeWorkRow;
  goal?: OfficeGoal;
  now: number;
  open: boolean;
  otherDepartment?: string;
}) {
  const openWork = useOpenWork();
  const line = rowLine(row, goal?.rows ?? [], now);
  const result = workRowAction(row) === "result";
  const answers = !open && (row.state === "needs-you" || row.state === "failed");
  return (
    <li data-work-row={row.id} data-open={open || undefined}
      className={cn(ROW_COLUMNS, "relative rounded-xl py-2 transition-colors duration-[120ms] motion-reduce:transition-none", open ? "bg-ink/[0.06] ring-1 ring-inset ring-accent" : "hover:bg-ink/[0.04]")}>
      <div className="flex min-w-0 items-center gap-3">
        <WorkAvatar botId={row.botId} name={row.botName} size={32} />
        <div className="min-w-0">
          <OpenDetails id={row.id} task={row.task} label={t("office.openDetails", { task: row.task })} open={open} className="text-[13px] font-medium leading-[18px] text-ink" />
          <p className="truncate text-[12px] leading-4 text-ink-tertiary" title={row.botName}>{otherDepartment ? `${row.botName} · ${otherDepartment}` : row.botName}</p>
          <StatusMark row={row} now={now} className="max-w-full @min-[900px]/work:hidden" />
        </div>
      </div>
      <div className="col-span-full row-start-2 flex min-w-0 flex-col items-start gap-1.5 ps-11 empty:hidden @min-[660px]/work:col-span-1 @min-[660px]/work:row-start-auto @min-[660px]/work:ps-0 @min-[660px]/work:empty:block">
        {line && <p data-work-line dir="auto" title={line} className="max-w-full truncate text-[13px] leading-[18px] text-ink-secondary">{line}</p>}
        <HoldingUp row={row} goal={goal} now={now} />
        {answers && <div className={ABOVE_DETAILS}><AnswerButtons row={row} goal={goal} /></div>}
      </div>
      <div><span className="sr-only">{t("office.column.progress")} </span><RowProgress row={row} /></div>
      <p className={cn(WIDEST_ONLY, "text-[13px] leading-[18px] tabular-nums text-ink-secondary")}>
        <span className="sr-only">{t("office.column.revisions")} </span>{row.revisions || t("botPanel.none")}
      </p>
      <div className={cn(WIDEST_ONLY, "min-w-0")}><StatusMark row={row} now={now} className="ui-chip bg-ink/[0.05]" /></div>
      <div className={cn(ABOVE_DETAILS, "justify-self-end")}>
        <button type="button" data-open-chat title={t("room.openBot", { name: row.botName })} onClick={() => openWork({ botId: row.botId, threadId: row.threadId })} className="ui-button ui-button-sm">
          {t(result ? "toolDetail.output" : "sidebar.newChat.open")}<span className="sr-only">, {row.task}</span>
        </button>
      </div>
    </li>
  );
}
