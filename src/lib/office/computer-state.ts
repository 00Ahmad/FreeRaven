import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

const STATE: Record<string, string> = {
  idle: "idle", ready: "ready", running: "running", init: "starting", provisioning: "provisioning", provisioned: "starting",
  cloning: "starting", starting: "starting", sleeping: "sleeping",
};

/** A cloud computer's state in words; nothing for a state the app has no word for. */
export function computerStateLabel(state: string): string | undefined {
  const key = STATE[state];
  return key ? t(`canvasComputers.state.${key}` as LocaleKey) : undefined;
}
