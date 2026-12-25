import { useCallback, useEffect, useRef, useState } from "react";

import type { OfficeRange, OfficeWorkView } from "../../../shared/office-work";
import { api } from "@/state/store";

export const WORK_POLL_MS = 3_000;

export function useOfficeWork(range: OfficeRange = "today"): { view: OfficeWorkView | null; error: string | null; refresh: () => void } {
  const [view, setView] = useState<OfficeWorkView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0);
  const shown = useRef(0);
  const read = useCallback(async (background: boolean) => {
    const turn = ++asked.current;
    try {
      const next = await api<OfficeWorkView>(range === "today" ? "/api/work" : `/api/work?range=${range}`, background ? { background } : undefined);
      if (turn < shown.current) return;
      shown.current = turn;
      setView(next);
      setError(null);
    } catch (cause) {
      if (turn >= shown.current) setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [range]);
  useEffect(() => {
    shown.current = asked.current + 1;
    void read(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void read(true);
    }, WORK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [read]);
  return { view, error, refresh: useCallback(() => void read(false), [read]) };
}
