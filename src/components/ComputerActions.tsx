import type { ReactNode } from "react";
import { Hand, Loader2, Moon } from "lucide-react";
import { t } from "@/lib/i18n";

type Sleep = { pending: boolean; disabled: boolean; onSleep: () => void };

export function ComputerActions({ take, tools = null, fullScreen, sleep }: {
  take: { joining: boolean; disabled: boolean; onTake: () => void } | null;
  tools?: ReactNode;
  fullScreen: ReactNode;
  sleep: Sleep | null;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2" data-testid="computer-actions">
      {take && (
        <button
          type="button"
          onClick={take.onTake}
          disabled={take.disabled}
          className="flex flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-3 py-2 text-[13px] font-medium text-accent-ink hover:brightness-110 disabled:opacity-50"
          title={t("computer.takeControlTitle")}
        >
          {take.joining ? <Loader2 size={14} className="animate-spin" /> : <Hand size={14} />}
          {t("computer.takeControl")}
        </button>
      )}
      {tools}
      {fullScreen}
      {sleep && (
        <button
          type="button"
          onClick={sleep.onSleep}
          disabled={sleep.disabled}
          className="flex flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-control px-3 py-2 text-[13px] text-ink hover:bg-raised-hover disabled:opacity-50"
          title={t("computer.sleepTitle")}
        >
          {sleep.pending ? <Loader2 size={14} className="animate-spin" /> : <Moon size={14} />}
          {t("vm.cloud.sleep")}
        </button>
      )}
    </div>
  );
}
