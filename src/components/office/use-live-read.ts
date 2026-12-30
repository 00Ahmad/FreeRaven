import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { WORK_CHANGED_FRAME } from "../../../shared/work-live";
import { listenLiveFrames } from "@/lib/live-events";
import { NOT_MODIFIED, type ReadVersion } from "@/state/api";
import { api } from "@/state/store";

/** How often a page re-reads when no push came: only a fallback for a live stream that is down. */
export const LIVE_POLL_MS = 3_000;
/** A read that has not answered by then counts as failed. */
export const LIVE_READ_TIMEOUT_MS = 10_000;

export interface LiveRead<T> {
  /** Null until the first read answers; the same object until what the server answers changes. */
  data: T | null;
  /** When `data` arrived, by this page's clock. */
  readAt: number;
  /** The last read failed: `data` may be out of date. */
  stale: boolean;
  /** While stale, when the server last answered, by this page's clock; null if it never has. */
  answeredAt: number | null;
  /** An outage the person has not put away. */
  problem: boolean;
  /** Reads again now, giving up on a read still waiting. */
  refresh: () => void;
  /** Puts this outage away until the next one. */
  dismiss: () => void;
}

interface Held<T> { data: T | null; readAt: number }
interface Health { stale: boolean; dismissed: boolean; answeredAt: number | null }

const HEALTHY: Health = { stale: false, dismissed: false, answeredAt: null };
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `GET path`, kept current: one read at a time, re-read at once on the live push and when the page shows again, polled
 * as a fallback, sent with If-None-Match. A reply is stored only when `same` says it differs from the one held, and
 * health changes only on the way into or out of an outage, so a page whose data stays the same does not re-render. */
export function useLiveRead<T>(path: string, same: (held: T, next: T) => boolean = sameJson): LiveRead<T> {
  const [held, setHeld] = useState<Held<T>>({ data: null, readAt: 0 });
  const [health, setHealth] = useState<Health>(HEALTHY);
  const current = useRef({ held, health });
  const sameRef = useRef(same);
  sameRef.current = same;
  const restart = useRef(() => {});

  useEffect(() => {
    const keep = (next: Held<T>) => { current.current.held = next; setHeld(next); };
    const mark = (next: Health) => {
      const was = current.current.health;
      if (was.stale === next.stale && was.dismissed === next.dismissed && was.answeredAt === next.answeredAt) return;
      current.current.health = next;
      setHealth(next);
    };
    const version: ReadVersion = { etag: null };
    let asked = 0, shown = 0, again = false, gone = false;
    let answeredAt: number | null = null;
    let running: AbortController | null = null;

    const read = async (background: boolean) => {
      if (running) { again = true; return; }
      const turn = ++asked;
      const stop = new AbortController();
      running = stop;
      const timer = window.setTimeout(() => stop.abort(), LIVE_READ_TIMEOUT_MS);
      const asking: ReadVersion = { etag: version.etag };
      try {
        const reply = await api<T>(path, { version: asking, signal: stop.signal, ...(background ? { background } : {}) });
        if (gone || turn < shown) return;
        shown = turn;
        version.etag = asking.etag;
        answeredAt = Date.now();
        const before = current.current.held.data;
        if (reply !== NOT_MODIFIED && (before === null || !sameRef.current(before, reply))) keep({ data: reply, readAt: Date.now() });
        mark(HEALTHY);
      } catch {
        if (gone || turn < shown) return;
        shown = turn;
        if (!current.current.health.stale) mark({ stale: true, dismissed: false, answeredAt });
      } finally {
        window.clearTimeout(timer);
        if (running === stop) {
          running = null;
          if (again && !gone) { again = false; void read(true); }
        }
      }
    };
    const visible = () => document.visibilityState === "visible";
    const nudge = () => { if (visible()) void read(true); };
    restart.current = () => {
      running?.abort();
      running = null;
      again = false;
      shown = asked + 1;
      void read(false);
    };

    void read(false);
    const poll = window.setInterval(nudge, LIVE_POLL_MS);
    const stopListening = listenLiveFrames({
      onFrame: (frame) => { const kind: string = frame.kind; if (kind === WORK_CHANGED_FRAME) nudge(); },
      onMissedFrames: nudge,
    });
    document.addEventListener("visibilitychange", nudge);
    return () => {
      gone = true;
      running?.abort();
      window.clearInterval(poll);
      stopListening();
      document.removeEventListener("visibilitychange", nudge);
    };
  }, [path]);

  const refresh = useCallback(() => restart.current(), []);
  const dismiss = useCallback(() => {
    const was = current.current.health;
    if (!was.stale || was.dismissed) return;
    current.current.health = { ...was, dismissed: true };
    setHealth(current.current.health);
  }, []);
  return useMemo(() => ({
    data: held.data, readAt: held.readAt, stale: health.stale, answeredAt: health.answeredAt, problem: health.stale && !health.dismissed, refresh, dismiss,
  }), [held, health, refresh, dismiss]);
}
