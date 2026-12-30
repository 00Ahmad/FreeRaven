import { useCallback, useState, useSyncExternalStore } from "react";

import type { OfficeWorkRow, WorkReviewRequest } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { api } from "@/state/store";
import type { Toast } from "../UndoToast";
import { useOffice } from "./office-context";

export const TOAST_MS = 6000;
let shown: Toast | null = null;
let hideTimer: number | undefined;
const listeners = new Set<() => void>();
function setShown(toast: Toast | null): void {
  shown = toast;
  window.clearTimeout(hideTimer);
  if (toast) hideTimer = window.setTimeout(() => setShown(null), TOAST_MS);
  for (const listener of listeners) listener();
}

export function useReviewToast(): [Toast | null, (toast: Toast | null) => void] {
  const toast = useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => shown, () => null);
  return [toast, setShown];
}

const review = (request: WorkReviewRequest) => api("/api/work/review", { method: "POST", body: JSON.stringify(request) });
const message = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

export interface ReviewActions {
  approve: () => void;
  sendBack: (reason: string) => Promise<boolean>;
  busy: boolean;
  error: string | null;
}

export function useReview(row: Pick<OfficeWorkRow, "id" | "task">): ReviewActions {
  const { refresh } = useOffice();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (request: WorkReviewRequest): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await review(request);
      return true;
    } catch (cause) {
      setError(t("office.review.failed", { message: message(cause) }));
      return false;
    } finally {
      setBusy(false);
      refresh();
    }
  }, [refresh]);
  const approve = useCallback(() => {
    void run({ rowId: row.id, action: "approve" }).then((done) => {
      if (!done) return;
      setShown({
        text: t("office.review.approvedToast", { task: row.task }),
        undo: () => { void review({ rowId: row.id, action: "undo" }).catch((cause: unknown) => setError(t("office.review.failed", { message: message(cause) }))).finally(refresh); },
      });
    });
  }, [run, row.id, row.task, refresh]);
  const sendBack = useCallback((reason: string) => run({ rowId: row.id, action: "send-back", reason }), [run, row.id]);
  return { approve, sendBack, busy, error };
}
