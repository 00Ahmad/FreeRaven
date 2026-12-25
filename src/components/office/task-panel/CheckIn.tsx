import { useState } from "react";

import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { messageAction } from "@/lib/office/row-actions";
import { useStoreDispatch } from "@/state/store-select";

export function CheckIn({ row, silence }: { row: OfficeWorkRow; silence: string }) {
  const dispatch = useStoreDispatch();
  const [asked, setAsked] = useState<"no" | "yes" | "failed">("no");
  const ask = () => {
    const action = messageAction(row, t("office.checkInMessage"));
    if (action?.type !== "send") return;
    setAsked("yes");
    dispatch({ ...action, onError: () => setAsked("failed") });
  };
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] leading-[18px] text-warning">{silence}</p>
        {!row.groupId && <button type="button" data-check-in disabled={asked === "yes"} onClick={ask} className="ui-button ui-button-md">{t("office.checkIn")}</button>}
      </div>
      {asked === "failed" && <p role="alert" className="text-[12px] leading-4 text-danger">{t("office.messageFailed")}</p>}
    </>
  );
}
