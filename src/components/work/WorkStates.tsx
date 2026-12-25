import { useEffect, useState } from "react";

import { t } from "@/lib/i18n";
import { useOffice } from "../office/office-context";
import { useOpenWork } from "./use-open-work";

const LOADING_AFTER_MS = 300;
const LINE = "px-2 py-6 text-center text-[13px] leading-[18px] text-ink-secondary";

export function WorkLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), LOADING_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return <p role="status" data-work-loading className={LINE}>{slow && t("activity.panel.loading")}</p>;
}

export function OfficeEmpty() {
  const { bots, sections, department } = useOffice();
  const openWork = useOpenWork();
  const bot = sections.find((each) => each.key === department)?.chiefs[0] ?? sections.flatMap((each) => each.chiefs)[0] ?? bots[0];
  return (
    <div className="flex flex-col items-center gap-1 py-6">
      <p data-work-empty className={LINE}>{t("work.empty")}</p>
      {bot && <button type="button" data-work-first onClick={() => openWork({ botId: bot.id, threadId: bot.threadId })} className="ui-button ui-button-primary">{t("office.message", { name: bot.name })}</button>}
    </div>
  );
}

export function DepartmentEmpty() {
  return <p data-work-none className={LINE}>{t("office.goalsEmpty")}</p>;
}
