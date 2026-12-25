import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { t } from "@/lib/i18n";
import { api, type Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { ConfirmDialog } from "../ConfirmDialog";

interface PendingMove { bot: Bot; destination: string; resolve: (moved: boolean) => void }

/** Moving a bot to another department, once the person confirms it. */
export function useBotMove(onError: (message: string | null) => void): { requestMove: (bot: Bot, destination: string) => Promise<boolean>; dialog: ReactNode } {
  const dispatch = useStoreDispatch();
  const [pending, setPending] = useState<PendingMove | null>(null);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => () => pendingRef.current?.resolve(false), []);
  const requestMove = (bot: Bot, destination: string) => new Promise<boolean>((resolve) => {
    pendingRef.current?.resolve(false);
    setPending({ bot, destination, resolve });
  });
  const cancel = useCallback(() => {
    pendingRef.current?.resolve(false);
    setPending(null);
  }, []);
  const move = async ({ bot, destination }: PendingMove) => {
    onError(null);
    try {
      const result: { sections: string[]; bots: Bot[] } = await api("/api/sidebar-sections", {
        method: "POST", body: JSON.stringify({ name: destination, botIds: [bot.id] }),
      });
      dispatch({ type: "sections", sections: result.sections });
      for (const patched of result.bots) dispatch({ type: "botPatched", bot: patched });
      return true;
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
      return false;
    }
  };
  return {
    requestMove,
    dialog: (
      <ConfirmDialog open={pending !== null} tone="neutral" title={t("canvas.moveConfirmTitle", { name: pending?.bot.name ?? t("canvas.bot"), team: pending?.destination || t("settings.section.general") })}
        body={t("canvas.moveConfirmBody")} confirmLabel={t("canvas.moveConfirm")} onCancel={cancel} onConfirm={() => {
          const confirmed = pendingRef.current;
          if (!confirmed) return;
          setPending(null);
          void move(confirmed).then(confirmed.resolve);
        }} />
    ),
  };
}
