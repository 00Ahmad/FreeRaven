import { useCallback, useMemo, useState } from "react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { answerAction, type AskReply } from "@/lib/office/answer";
import { checkedBy, messageAction, stopRow, tryAgainAction } from "@/lib/office/row-actions";
import { api, type Action } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { useOffice } from "./office-context";

export interface RowActions {
  answer?: (reply: AskReply) => void;
  tryAgain?: () => void;
  stop?: () => void;
  /** The person can write to the bot in this row's conversation from here. */
  writable: boolean;
  /** An action was sent and the next read hasn't shown its effect yet. */
  sent: boolean;
  error: string | null;
}

/** Everything the person can do to one row without opening its conversation; what a row can't take is absent. */
export function useRowActions(row: OfficeWorkRow, goal?: OfficeGoal): RowActions {
  const dispatch = useStoreDispatch();
  const { refresh } = useOffice();
  const stamp = `${row.id}:${row.state}:${row.ask && "requestId" in row.ask ? row.ask.requestId : ""}:${row.lastActivityAt ?? ""}`;
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const failed = useCallback((message: string) => { setSentAt(null); setError(t("office.answerFailed", { message })); }, []);
  const run = useCallback((action: Action | undefined) => {
    if (!action) return;
    setError(null);
    setSentAt(stamp);
    dispatch(action.type === "send" ? { ...action, onError: () => { setSentAt(null); setError(t("office.messageFailed")); } } : action);
  }, [dispatch, stamp]);
  return useMemo(() => {
    const { ask } = row;
    const checked = checkedBy(row, goal);
    const again = tryAgainAction(row, goal, checked ? t("office.checkAgainMessage", { task: checked.task }) : t("office.tryAgainMessage", { task: row.task }));
    const stopping = stopRow(row, goal);
    const writable = Boolean(messageAction(row, "x"));
    return {
      ...(ask && ask.kind !== "open" && (ask.kind !== "reply" || writable) ? { answer: (reply: AskReply) => run(answerAction(ask, row, reply, failed)) } : {}),
      ...(again ? { tryAgain: () => run(again) } : {}),
      ...(stopping ? {
        stop: () => {
          if (stopping.via === "turn") return run(stopping.action);
          setError(null);
          setSentAt(stamp);
          void api(stopping.path, { method: "POST" }).then(refresh, (cause: unknown) => { setSentAt(null); setError(cause instanceof Error ? cause.message : String(cause)); });
        },
      } : {}),
      writable, sent: sentAt === stamp, error,
    };
  }, [row, goal, run, failed, refresh, sentAt, stamp, error]);
}
