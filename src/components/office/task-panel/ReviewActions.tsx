import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { useReview } from "../use-review";

const BUTTON = "ui-button ui-button-sm min-h-8 pointer-coarse:min-h-11";

export const reviewable = (row: OfficeWorkRow): boolean =>
  row.state === "done" && row.replacedBy === undefined && row.review?.state !== "approved" && row.review?.state !== "sent-back";

export function ReviewActions({ row }: { row: OfficeWorkRow }) {
  const { approve, sendBack, busy, error } = useReview(row);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const fieldId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (asking) field.current?.focus(); }, [asking]);
  const cancel = () => { setAsking(false); setReason(""); };
  const submit = () => {
    if (!reason.trim() || busy) return;
    void sendBack(reason.trim()).then((sent) => { if (sent) cancel(); });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") { event.stopPropagation(); cancel(); }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
  };
  return (
    <div data-review-actions className="flex flex-col gap-1.5">
      {asking ? (
        <form data-send-back className="flex flex-col gap-1.5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <label htmlFor={fieldId} className="text-[12px] leading-4 text-ink-secondary">{t("office.review.reason")}</label>
          <textarea ref={field} id={fieldId} rows={2} dir="auto" value={reason} onChange={(event) => setReason(event.target.value)} onKeyDown={onKeyDown}
            className="field-sizing-content max-h-32 min-h-14 resize-none rounded-lg border border-hairline/60 bg-inset px-2.5 py-[6px] text-[13px] leading-[18px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent" />
          <div className="flex flex-wrap gap-2">
            <button type="submit" data-send-back-submit disabled={busy || !reason.trim()} className={`${BUTTON} ui-button-primary`}>{t("office.review.sendBackSubmit")}</button>
            <button type="button" onClick={cancel} className={`${BUTTON} ui-button-ghost`}>{t("common.cancel")}</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-approve onClick={approve} disabled={busy} className={`${BUTTON} ui-button-primary`}>{t("office.review.approve")}</button>
          <button type="button" data-send-back-open onClick={() => setAsking(true)} disabled={busy} className={BUTTON}>{t("office.review.sendBack")}</button>
        </div>
      )}
      {error && <p role="alert" className="text-[12px] leading-4 text-danger">{error}</p>}
    </div>
  );
}
