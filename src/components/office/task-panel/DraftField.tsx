import { SendHorizontal } from "lucide-react";
import type { KeyboardEvent } from "react";

import { t } from "@/lib/i18n";
import type { DraftSend } from "./use-draft";

export function DraftField({ draft, label, name }: { draft: DraftSend; label: string; name: string }) {
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    draft.send();
  };
  return (
    <form data-draft-field={name} className="flex min-w-0 flex-1 flex-col gap-1" onSubmit={(event) => { event.preventDefault(); draft.send(); }}>
      <div className="flex items-end gap-1.5">
        <textarea rows={1} dir="auto" value={draft.text} aria-label={label} placeholder={label} onChange={(event) => draft.type(event.target.value)} onKeyDown={onKeyDown}
          className="field-sizing-content max-h-32 min-h-8 min-w-0 flex-1 resize-none rounded-lg border border-hairline/60 bg-inset px-2.5 py-[6px] text-[13px] leading-[18px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent" />
        <button type="submit" disabled={!draft.text.trim()} aria-label={t("office.send")} title={t("office.send")} className="ui-icon-button shrink-0">
          <SendHorizontal size={16} aria-hidden="true" className="rtl:-scale-x-100" />
        </button>
      </div>
      {draft.failed !== undefined && (
        <p role="alert" className="text-[12px] leading-4 text-danger">{draft.failed ? t("office.answerFailed", { message: draft.failed }) : t("office.messageFailed")}</p>
      )}
    </form>
  );
}
