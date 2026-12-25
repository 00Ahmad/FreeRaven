import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { TeamMapEdge } from "@/lib/team-map";
import { useShowThreads } from "@/lib/thread-preferences";
import { formatTime, openBot, openThread, type Bot } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";

const SHOWN = 12;
const TONE: Record<TeamMapEdge["state"], string> = { running: "bg-success/15 text-success", queued: "bg-warning/15 text-warning", connected: "bg-control text-ink-secondary" };

function edgeLabel(edge: TeamMapEdge): string {
  if (edge.state === "running") return t("canvas.edge.working");
  if (edge.state === "queued") return t("canvas.edge.queued");
  return edge.lastAt ? formatTime(edge.lastAt) : t("canvas.edge.connected");
}

export function EdgeRow({ edge, bots }: { edge: TeamMapEdge; bots: Bot[] }) {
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
      {edge.reason && <span title={edge.reason} className="max-w-[220px] truncate text-[12px] text-ink-secondary">{edge.reason}</span>}
      <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium leading-4", TONE[edge.state])}>{edgeLabel(edge)}</span>
    </button>
  );
}

export function HandoffList({ edges, bots }: { edges: readonly TeamMapEdge[]; bots: Bot[] }) {
  if (!edges.length) return null;
  return (
    <details data-handoff-list className="shrink-0 border-t border-hairline/40 bg-panel px-6 py-3">
      <summary className="cursor-pointer text-[12px] leading-4 text-ink-secondary">{t("canvas.whoHandsOn")} · {edges.length}</summary>
      <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">{edges.slice(0, SHOWN).map((edge) => <EdgeRow key={`${edge.sourceBotId}:${edge.targetBotId}`} edge={edge} bots={bots} />)}</div>
    </details>
  );
}
