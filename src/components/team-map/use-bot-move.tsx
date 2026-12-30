import { useCallback } from "react";

import { t } from "@/lib/i18n";
import { api, type Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { useReviewToast } from "../office/use-review";

const homeOf = (bot: Bot) => bot.section?.trim() ?? "";

/** Moves a bot to another department at once and offers Undo, which moves it back. */
export function useBotMove(onError: (message: string | null) => void): (bot: Bot, destination: string) => Promise<boolean> {
  const dispatch = useStoreDispatch();
  const [, showToast] = useReviewToast();
  const place = useCallback(async (bot: Bot, destination: string) => {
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
  }, [dispatch, onError]);
  return useCallback(async (bot: Bot, destination: string) => {
    const from = homeOf(bot);
    const moved = await place(bot, destination);
    if (moved) showToast({
      text: t("canvas.moved", { name: bot.name, team: destination || t("settings.section.general") }),
      undo: () => { void place({ ...bot, section: destination }, from); },
    });
    return moved;
  }, [place, showToast]);
}
