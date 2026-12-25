import type { OfficeWorkRow } from "../../../shared/office-work";
import { intlLocale, t } from "@/lib/i18n";
import { openNeeds } from "@/lib/office/dependencies";
import { localizedRelativeTime } from "@/lib/relative-time";
import { stepLine } from "../office/office-words";

const NEEDS_NAMED = 2;
const JUST_NOW_MS = 45_000;

function needsLine(row: OfficeWorkRow, rows: readonly OfficeWorkRow[]): string | undefined {
  const names = openNeeds(row, rows).map((need) => need.task);
  const hidden = row.hiddenNeeds ?? 0;
  if (!names.length) return hidden ? hidden === 1 ? t("office.needsHiddenOne") : t("office.needsHidden", { count: hidden }) : undefined;
  const more = Math.max(0, names.length - NEEDS_NAMED) + hidden;
  const listed = [...names.slice(0, NEEDS_NAMED), ...(more ? [t("office.more", { count: more })] : [])];
  return t("office.needsFirst", { names: new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(listed) });
}

export function timeLine(row: Pick<OfficeWorkRow, "startedAt" | "finishedAt">, now: number): string | undefined {
  const ended = row.finishedAt !== undefined, time = row.finishedAt ?? row.startedAt;
  if (time === undefined) return undefined;
  if (now - time < JUST_NOW_MS) return t(ended ? "office.endedNow" : "office.startedNow");
  return t(ended ? "chat.goals.ended" : "chat.goals.started", { time: localizedRelativeTime(time, intlLocale(), now) });
}

export function rowLine(row: OfficeWorkRow, rows: readonly OfficeWorkRow[], now: number): string | undefined {
  const said = (() => {
    switch (row.state) {
      case "needs-you": return row.ask?.text ?? row.question;
      case "waiting": return needsLine(row, rows) ?? stepLine(row.plan);
      case "working": return stepLine(row.plan);
      default: return row.result;
    }
  })();
  return said || timeLine(row, now);
}
