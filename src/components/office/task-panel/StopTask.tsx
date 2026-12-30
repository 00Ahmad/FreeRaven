import { CircleStop } from "lucide-react";
import { useEffect, useState } from "react";

import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { TOAST_MS, useReviewToast } from "../use-review";

/** Rows whose stop waits out its Undo; kept outside the panel so reopening the task doesn't offer Stop twice. */
const waitingRows = new Set<string>();
const listeners = new Set<() => void>();
function setWaiting(rowId: string, waiting: boolean): void {
  if (waiting) waitingRows.add(rowId);
  else waitingRows.delete(rowId);
  for (const listener of listeners) listener();
}

/** Stop sends after the Undo toast runs out, or at once when the page goes away. */
export function StopTask({ row, stop, sent }: { row: OfficeWorkRow; stop: () => void; sent: boolean }) {
  const [, showToast] = useReviewToast();
  const [waiting, setShown] = useState(() => waitingRows.has(row.id));
  useEffect(() => {
    const listener = () => setShown(waitingRows.has(row.id));
    listener();
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, [row.id]);
  const start = () => {
    const rowId = row.id;
    let settled = false;
    const settle = (send: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", sendNow);
      setWaiting(rowId, false);
      if (send) stop();
    };
    const sendNow = () => settle(true);
    const timer = window.setTimeout(sendNow, TOAST_MS);
    window.addEventListener("pagehide", sendNow);
    setWaiting(rowId, true);
    showToast({ text: t("office.stopTaskBody", { name: row.botName }), undo: () => settle(false) });
  };
  return (
    <button type="button" data-stop-task disabled={sent || waiting} aria-label={t("office.stopTask")} title={t("office.stopTask")} onClick={start} className="ui-button shrink-0">
      <CircleStop size={14} aria-hidden="true" />{t("chat.stop")}
    </button>
  );
}
