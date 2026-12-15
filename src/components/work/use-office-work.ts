import { useCallback, useEffect, useState } from "react";

import type { OfficeWorkView } from "../../../shared/office-work";
import { api } from "@/state/store";

export const WORK_POLL_MS = 3_000;

export function useOfficeWork(): { view: OfficeWorkView | null; error: string | null; refresh: () => void } {
  const [view, setView] = useState<OfficeWorkView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = useCallback(async (background: boolean) => {
    try {
      setView(await api<OfficeWorkView>("/api/work", background ? { background } : undefined));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);
  useEffect(() => {
    void read(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void read(true);
    }, WORK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [read]);
  return { view, error, refresh: useCallback(() => void read(false), [read]) };
}
