import { planOfMessage } from "../office-work-plan.ts";
import type { Message, Store, StoreChange } from "../store.ts";
import type { PlanReader } from "./input.ts";

export const PUSH_EVERY_MS = 1_000;
/** Past this many conversations remembered, the reads start over rather than grow. */
export const THREADS_KEPT = 5_000;
/** A conversation's reads are kept at most this long: an imported transcript is written without a change for it. */
export const READ_AGAIN_MS = 30_000;

export type After = (ms: number, run: () => void) => void;

export interface WorkLiveDeps {
  store: Pick<Store, "onChange" | "groups">;
  lastRowAt(threadId: string): number | undefined;
  planOf: PlanReader;
  after?: After;
  now?: () => number;
  log?: (line: string) => void;
}

export interface WorkLive {
  /** Moves on every change that may alter what the Team map, the Project map or the Work tab shows. */
  generation(): number;
  wrote(): void;
  /** As `deps.lastRowAt`, read again only after the conversation changed. */
  lastRowAt(threadId: string): number | undefined;
  /** As `deps.planOf`, read again only after the conversation changed. */
  planOf: PlanReader;
  /** At once on a change, then at most once per `PUSH_EVERY_MS` while changes keep coming. */
  onChanged(listener: () => void): () => void;
  close(): void;
}

const unrefAfter: After = (ms, run) => { setTimeout(run, ms).unref?.(); };

const shownByWork = (message: Message) => message.card !== undefined || planOfMessage(message) !== undefined;

function threadOf(change: StoreChange): string | undefined {
  return "threadId" in change ? change.threadId : undefined;
}

function keptReads<V>(now: () => number) {
  const kept = new Map<string, { until: number; value: V }>();
  return {
    get(key: string): V | undefined {
      const entry = kept.get(key);
      if (!entry) return undefined;
      if (now() < entry.until) return entry.value;
      kept.delete(key);
      return undefined;
    },
    set(key: string, value: V) {
      if (!kept.has(key) && kept.size >= THREADS_KEPT) kept.clear();
      kept.set(key, { until: now() + READ_AGAIN_MS, value });
    },
    delete(key: string) {
      kept.delete(key);
    },
  };
}

export function createWorkLive(deps: WorkLiveDeps): WorkLive {
  const after = deps.after ?? unrefAfter;
  const listeners = new Set<() => void>();
  const lastRows = keptReads<{ at: number | undefined }>(deps.now ?? Date.now);
  const plans = keptReads<Map<string, ReturnType<PlanReader>>>(deps.now ?? Date.now);
  let generation = 0;
  let cooling = false;
  let pending = false;

  const dmThread = (threadId: string) => deps.store.groups.some((group) => group.dm === true && group.threadId === threadId);

  const touchesWork = (change: StoreChange): boolean => {
    switch (change.type) {
      case "message": return shownByWork(change.message) || dmThread(change.threadId);
      case "message.patch": return shownByWork(change.message);
      default: return true;
    }
  };

  const push = () => {
    if (cooling) {
      pending = true;
      return;
    }
    cooling = true;
    for (const listener of Array.from(listeners)) {
      try {
        listener();
      } catch (error) {
        deps.log?.(`work live: change listener threw: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    after(PUSH_EVERY_MS, () => {
      cooling = false;
      if (!pending) return;
      pending = false;
      push();
    });
  };

  const changed = () => {
    generation += 1;
    push();
  };

  const stop = deps.store.onChange((change) => {
    const threadId = threadOf(change);
    if (threadId !== undefined) {
      lastRows.delete(threadId);
      plans.delete(threadId);
    }
    if (touchesWork(change)) changed();
  });

  return {
    generation: () => generation,
    wrote: changed,
    lastRowAt(threadId) {
      const kept = lastRows.get(threadId);
      if (kept) return kept.at;
      const at = deps.lastRowAt(threadId);
      lastRows.set(threadId, { at });
      return at;
    },
    planOf(threadId, from, until, botId) {
      const key = JSON.stringify([from, until, botId]);
      const kept = plans.get(threadId);
      if (kept?.has(key)) return kept.get(key);
      const plan = deps.planOf(threadId, from, until, botId);
      if (kept) kept.set(key, plan);
      else plans.set(threadId, new Map([[key, plan]]));
      return plan;
    },
    onChanged(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    close() {
      stop();
      listeners.clear();
    },
  };
}
