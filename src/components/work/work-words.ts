import type { OfficeRowState } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

const STATE_KEY: Record<OfficeRowState, LocaleKey> = {
  "needs-you": "needsYou.title",
  working: "chat.handoff.working",
  waiting: "task.waiting",
  done: "chat.handoff.done",
  failed: "chat.handoff.failed",
  stopped: "chat.turnStopped",
};

export const stateLabel = (state: OfficeRowState): string => t(STATE_KEY[state]);

export const STATE_DOT: Record<OfficeRowState, string> = {
  "needs-you": "bg-warning",
  working: "bg-success",
  waiting: "bg-ink-tertiary",
  done: "bg-ink-secondary",
  failed: "bg-danger",
  stopped: "bg-ink-tertiary",
};
