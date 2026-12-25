import { useId } from "react";

import type { TeamMapTask } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";
import { CARD_PART } from "@/lib/office/team-map-card";
import { teamMapStatus, type TeamMapStatus } from "@/lib/team-map";
import type { Bot } from "@/state/store";
import { teamBotName, useTeamPeople } from "@/state/team-people";
import { countOf } from "../office/office-words";
import { StatusMark } from "../office/StatusMark";
import { CardFooter } from "./CardFooter";
import { CardHead } from "./CardHead";
import type { CardView } from "./card-view";
import { GoalsArea } from "./GoalsArea";
import { LiveStatus } from "./LiveStatus";
import { TaskArea } from "./TaskArea";

export interface BotCardProps {
  bot: Bot;
  view: CardView;
  width: number;
  now: number;
  openRowId: string | null;
  selected: boolean;
  moving: boolean;
  connected: boolean;
  tagged?: boolean;
  /** Set while a message just sent from the map acknowledges this card; a new value restarts it. */
  sent?: number;
  /** The site the bot's built-in browser shows while it works; it takes the card's status line. */
  browsing?: string;
  /** What the bot is on now, given only when the reader may open that conversation. */
  task?: TeamMapTask;
  onComputer?: (bot: Bot) => void;
  onArrange?: (bot: Bot, delta: number) => void;
}

type PartProps = Pick<BotCardProps, "bot" | "selected" | "onComputer" | "onArrange" | "now" | "openRowId"> & { name: string; status: TeamMapStatus };

function PlainCard({ bot, name, status, selected, task, onComputer, onArrange }: PartProps & Pick<BotCardProps, "task">) {
  const taskId = useId();
  return (
    <>
      <CardHead bot={bot} name={name} describedBy={task ? taskId : undefined} onArrange={onArrange} className="w-full flex-1 gap-3 px-4">
        {task && <span id={taskId} data-bot-task dir="auto" title={task.task} className="mt-0.5 block truncate text-[12px] leading-4 text-ink-secondary">
          <span aria-hidden="true">↳ </span>{task.task}{task.plan && <span className="sr-only">{`, ${t("cloudSetup.progress", task.plan)}`}</span>}</span>}
        {task?.plan && <span data-bot-task-progress aria-hidden="true" className="mt-1 block h-[3px] overflow-hidden rounded-full bg-ink/10">
          <span className="block h-full rounded-full bg-success" style={{ width: `${progressShare(task.plan) * 100}%` }} /></span>}
      </CardHead>
      <CardFooter bot={bot} quiet={!selected} onComputer={selected ? onComputer : undefined}><LiveStatus bot={bot} name={name} status={status} /></CardFooter>
    </>
  );
}

function TaskCard({ bot, name, status, view, now, onComputer, onArrange }: PartProps & { view: Extract<CardView, { kind: "task" }> }) {
  const { row } = view.work;
  const live = status.browsing !== undefined || status.tone === "danger";
  return (
    <>
      <div className="flex shrink-0 items-start" style={{ height: CARD_PART.head }}>
        <CardHead bot={bot} name={name} onArrange={onArrange} className="h-full flex-1 gap-2.5 ps-3" />
        <span data-card-status className="flex h-8 max-w-[104px] shrink-0 items-center pe-3 pt-1.5">{live ? <LiveStatus bot={bot} name={name} status={status} /> : <StatusMark row={row} now={now} />}</span>
      </div>
      <TaskArea view={view} />
      <span className="flex-1" />
      <CardFooter bot={bot} quiet={false} onComputer={onComputer}>
        {Boolean(row.revisions) && <span data-card-revised className="min-w-0 truncate px-1 text-[12px] leading-4 text-ink-secondary">{t("office.revised", { count: row.revisions! })}</span>}
      </CardFooter>
    </>
  );
}

function GoalsCard({ bot, name, status, view, openRowId, onComputer, onArrange }: PartProps & { view: Extract<CardView, { kind: "goals" }> }) {
  return (
    <>
      <div className="flex shrink-0 items-start" style={{ height: CARD_PART.head }}>
        <CardHead bot={bot} name={name} onArrange={onArrange} className="h-full flex-1 gap-2.5 ps-3" />
        <span data-card-goals className="flex h-8 shrink-0 items-center pe-3 pt-1.5 text-[12px] leading-4 text-ink-secondary">{countOf("goals", view.work.total)}</span>
      </div>
      <GoalsArea work={view.work} botId={bot.id} openRowId={openRowId} />
      <span className="flex-1" />
      <CardFooter bot={bot} quiet={false} onComputer={onComputer}><LiveStatus bot={bot} name={name} status={status} /></CardFooter>
    </>
  );
}

const showsOpenRow = (view: CardView, rowId: string | null): boolean => rowId !== null
  && (view.kind === "task" ? view.open : view.kind === "goals" && view.work.lines.some((line) => line.rowId === rowId));

export function BotCard({ view, width, tagged = false, sent, moving, connected, browsing, task, ...rest }: BotCardProps) {
  const { bot, selected, openRowId } = rest;
  const name = teamBotName(bot, useTeamPeople());
  const part = { ...rest, name, status: teamMapStatus(bot, browsing) };
  const open = showsOpenRow(view, openRowId);
  return (
    <article data-card={view.kind} data-card-open={open || undefined} style={{ width, height: view.height }}
      className={cn("group/card relative shrink-0 rounded-xl border bg-card shadow-sm transition-colors motion-reduce:transition-none",
        selected ? "border-accent/60 ring-1 ring-accent/15" : open ? "border-accent ring-1 ring-accent" : connected ? "border-accent/40" : "border-hairline/50 hover:border-ink-secondary/40",
        tagged && "border-accent ring-4 ring-accent/25", moving && "opacity-35")}>
      {sent !== undefined && <span key={sent} data-sent-highlight aria-hidden="true" className="pointer-events-none absolute -inset-px animate-sent-border rounded-xl border-2 border-accent motion-reduce:animate-none" />}
      <div className="flex size-full flex-col overflow-hidden rounded-[inherit]">
        {view.kind === "plain" ? <PlainCard {...part} task={task} /> : view.kind === "task" ? <TaskCard {...part} view={view} /> : <GoalsCard {...part} view={view} />}
      </div>
    </article>
  );
}
