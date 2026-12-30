import { useState } from "react";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { teamMapLineLabel, type TeamMapEdge } from "@/lib/team-map";
import { mapWhen } from "@/lib/team-map-time";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBot, openThread, type Bot } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";

export const HANDOFFS_SHOWN = 12;
const TONE: Record<TeamMapEdge["state"], string> = { running: "bg-success/15 text-success", queued: "bg-warning/15 text-warning", connected: "bg-control text-ink-secondary" };

function edgeLabel(edge: TeamMapEdge, now: number): string {
  if (edge.state !== "connected") return teamMapLineLabel(edge);
  return edge.lastAt ? mapWhen(edge.lastAt, now) : t("canvas.edge.connected");
}

export function EdgeRow({ edge, bots, now = Date.now() }: { edge: TeamMapEdge; bots: Bot[]; now?: number }) {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const source = bots.find((bot) => bot.id === edge.sourceBotId);
  const target = bots.find((bot) => bot.id === edge.targetBotId);
  if (!source || !target) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (!edge.groupId && edge.threadId) openThread(store.dispatch, { botId: target.id, threadId: edge.threadId }, store.state(), showThreads);
        else if (edge.groupId) store.dispatch({ type: "select", id: edge.groupId });
        else openBot(store.dispatch, target, showThreads);
      }}
      className="flex w-full items-center gap-3 rounded-xl border border-hairline/40 bg-card px-3 py-2.5 text-start transition hover:bg-raised/50 motion-reduce:transition-none"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-[13px] font-medium text-ink">{source.name}</span>
        <ArrowRight size={14} aria-hidden="true" className={cn("shrink-0 rtl:-scale-x-100", edge.state === "connected" ? "text-ink-secondary" : "text-accent")} />
        <span className="truncate text-[13px] font-medium text-ink">{target.name}</span>
      </span>
      {edge.reason && <span title={edge.reason} className="max-w-[220px] truncate text-[12px] text-ink-secondary max-sm:hidden">{edge.reason}</span>}
      <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium leading-4 tabular-nums", TONE[edge.state])}>{edgeLabel(edge, now)}</span>
    </button>
  );
}

/** Every line on the map as a row; `more` counts the past chats the server left out. */
export function HandoffList({ edges, bots, now, more = 0 }: { edges: readonly TeamMapEdge[]; bots: Bot[]; now: number; more?: number }) {
  const [all, setAll] = useState(false);
  if (!edges.length) return null;
  const shown = all ? edges : edges.slice(0, HANDOFFS_SHOWN);
  return (
    <details data-handoff-list className="shrink-0 border-t border-hairline/40 bg-panel px-6 py-3 max-sm:px-4">
      <summary className="cursor-pointer text-[12px] leading-4 text-ink-secondary touch:py-3">{t("canvas.whoHandsOn")} · {edges.length}</summary>
      <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
        {shown.map((edge) => <EdgeRow key={`${edge.sourceBotId}:${edge.targetBotId}`} edge={edge} bots={bots} now={now} />)}
        {(edges.length > HANDOFFS_SHOWN || more > 0) && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
          {edges.length > HANDOFFS_SHOWN && <button type="button" data-handoff-all aria-expanded={all} onClick={() => setAll(!all)} className="ui-button ui-button-sm touch:min-h-10">
            {all ? t("canvas.handoffs.fewer") : t("canvas.handoffs.all", { count: edges.length })}</button>}
          {more > 0 && <span data-handoff-more className="text-[12px] leading-4 text-ink-tertiary">{t("canvas.handoffs.more", { count: more })}</span>}
        </div>}
      </div>
    </details>
  );
}
