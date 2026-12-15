import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";

import { visibleMessages, type Bot } from "@/state/store";
import { cn } from "@/lib/cn";
import { formatTime, toRows, type InspectorPage, type InspectorRow } from "@/lib/inspector";
import { listenLiveFrames } from "@/lib/live-events";
import type { RuntimeEvent } from "../../../shared/runtime-events";
import { RunLog } from "../RunLog";
import { timelineEvents } from "@/lib/taskTimeline";
import { t } from "@/lib/i18n";
import { appendInspectorRuntime, mergeInspectorSnapshot, INSPECTOR_WINDOW_LIMIT } from "@/lib/inspector-window";
import { serverFetch } from "@/lib/relay-server";
import type { InspectorLens } from "./activity-tabs";

/**
 * One conversation's run log, runtime events and raw protocol messages. Disk persistence can lag behind live delivery,
 * even for equal-time events. Native expansion resets on a loaded snapshot: its positional keys are not identities.
 */
export function InspectorLog({ bot, lens }: { bot: Bot; lens: InspectorLens }) {
  const threadId = bot.threadId;
  const activity = useMemo(() => timelineEvents(visibleMessages(bot), bot), [bot]);
  const [page, setPage] = useState<InspectorPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const loadAbort = useRef<AbortController | null>(null);
  const managedRefresh = useRef<() => void>(() => {});

  const load = useCallback(async () => {
    loadAbort.current?.abort();
    const controller = new AbortController();
    loadAbort.current = controller;
    try {
      const res = await serverFetch(`/api/threads/${threadId}/events?limit=${INSPECTOR_WINDOW_LIMIT}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`${res.status}`);
      // SAFETY: the same-version harness's typed inspector endpoint; malformed transport data is handled by catch.
      const next = (await res.json()) as InspectorPage;
      if (controller.signal.aborted) return;
      setPage((previous) => mergeInspectorSnapshot(previous, next));
      setExpanded((previous) => new Set([...previous].filter((key) => key.startsWith("runtime:"))));
      setError(null);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (loadAbort.current === controller) loadAbort.current = null;
    }
  }, [threadId]);

  useEffect(() => {
    setPage(null);
    setExpanded(new Set());
    stickToBottom.current = true;
    return () => loadAbort.current?.abort();
  }, [load]);

  useEffect(() => {
    let alive = true;
    let settle: ReturnType<typeof setTimeout> | null = null;
    let refreshGeneration = 0;
    let refreshing = false;
    const pendingRuntime: RuntimeEvent[] = [];
    let batch: RuntimeEvent[] = [];
    let batchTimer: ReturnType<typeof setTimeout> | null = null;

    const flushBatch = () => {
      if (batchTimer) clearTimeout(batchTimer);
      batchTimer = null;
      const events = batch;
      batch = [];
      if (events.length) setPage((prev) => appendInspectorRuntime(prev, events));
    };
    const appendRuntime = (runtime: RuntimeEvent) => {
      batch.push(runtime);
      if (batch.length >= INSPECTOR_WINDOW_LIMIT) flushBatch();
      else batchTimer ??= setTimeout(flushBatch, 16);
    };

    const flushPendingRuntime = () => {
      for (const runtime of pendingRuntime.splice(0)) appendRuntime(runtime);
    };

    const refresh = async () => {
      flushBatch();
      const generation = ++refreshGeneration;
      refreshing = true;
      await load();
      // A later refresh aborts the earlier fetch, and only its completion owns the buffered live tail.
      if (!alive || generation !== refreshGeneration) return;
      refreshing = false;
      flushPendingRuntime();
    };
    const requestRefresh = () => void refresh();
    managedRefresh.current = requestRefresh;

    const stopLive = listenLiveFrames({
      onMissedFrames: requestRefresh,
      onFrame: (frame) => {
        if (frame.kind !== "runtime") return;
        const runtime = frame.event;
        if (runtime.threadId !== threadId) return;
        if (refreshing) pendingRuntime.push(runtime);
        else appendRuntime(runtime);
        if (runtime.type === "turn.completed" || runtime.type === "runtime.error") {
          if (settle) clearTimeout(settle);
          settle = setTimeout(requestRefresh, 400);
        }
      },
    });
    requestRefresh();
    return () => {
      alive = false;
      if (managedRefresh.current === requestRefresh) managedRefresh.current = () => {};
      stopLive();
      if (settle) clearTimeout(settle);
      if (batchTimer) clearTimeout(batchTimer);
      batch = [];
    };
  }, [threadId, load]);

  const entries = useMemo(
    () => (page ? page.entries.filter((e) => (lens === "raw" ? e.kind === "native" : e.kind === "runtime")) : []),
    [page, lens],
  );
  const rows = useMemo(() => toRows(entries), [entries]);

  useEffect(() => {
    const retained = new Set(["runtime", "native"].flatMap((kind) =>
      toRows(page?.entries.filter((entry) => entry.kind === kind) ?? []).map((row) => `${row.kind}:${row.key}`)));
    setExpanded((previous) => {
      const next = new Set([...previous].filter((key) => retained.has(key)));
      return next.size === previous.size ? previous : next;
    });
  }, [page]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [page, rows.length, lens]);
  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (lens === "run") return <RunLog key={threadId} events={activity} />;

  const shown = entries.length;
  const total = lens === "raw" ? (page?.total.native ?? 0) : (page?.total.runtime ?? 0);
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-hairline/40 px-4 pb-2">
        <span className="min-w-0 flex-1 truncate text-[12px] text-ink-secondary">
          {page ? (shown < total ? t("inspector.entries.lastOf", { shown, total }) : t("inspector.entries.count", { count: shown })) : t("inspector.entries.loading")}
        </span>
        <button type="button" onClick={() => managedRefresh.current()} className="ui-icon-button ui-button-ghost shrink-0"
          title={t("inspector.reload")} aria-label={t("inspector.reload")}>
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>
      <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto font-mono text-[12px]">
        {error && <div className="px-4 py-3 text-danger">{t("inspector.loadFailed", { error })}</div>}
        {page && rows.length === 0 && !error && (
          <div className="px-4 py-6 text-ink-secondary">
            {t(lens === "raw" ? "inspector.emptyRaw" : "inspector.emptyEvents")}
          </div>
        )}
        {rows.map((row) => (
          <Row key={row.key} row={row} open={expanded.has(`${row.kind}:${row.key}`)} onToggle={() => toggle(`${row.kind}:${row.key}`)} />
        ))}
      </div>
    </>
  );
}

function Row({ row, open, onToggle }: { row: InspectorRow; open: boolean; onToggle: () => void }) {
  return (
    <div
      className={cn(
        "border-b border-hairline/20",
        row.tone === "boundary" && "bg-raised/40",
        row.tone === "error" && "bg-danger/10",
      )}
    >
      <button onClick={onToggle} className="flex w-full items-start gap-2 px-3 py-1.5 text-start hover:bg-ink/[0.06]">
        <span className="mt-[1px] shrink-0 text-ink-secondary">{open ? <ChevronDown size={12} /> : <ChevronRight size={12} className="rtl:-scale-x-100" />}</span>
        <span className="shrink-0 tabular-nums text-ink-secondary">{formatTime(row.at)}</span>
        <span
          className={cn(
            "shrink-0 rounded px-1 text-[11px]",
            row.kind === "native" ? "bg-accent/15 text-accent" : row.tone === "error" ? "bg-danger/20 text-danger" : "bg-inset text-ink-secondary",
          )}
        >
          {row.tag}
          {row.count > 1 ? ` ×${row.count}` : ""}
        </span>
        <span className={cn("min-w-0 flex-1 truncate", row.tone === "error" ? "text-danger" : "text-ink")}>{row.summary}</span>
      </button>
      {open && (
        <pre className="max-h-[50vh] overflow-auto whitespace-pre-wrap break-all border-t border-hairline/20 bg-app px-3 py-2 text-[11px] leading-relaxed text-ink">
          {JSON.stringify(row.data, null, 2)}
        </pre>
      )}
    </div>
  );
}
