import { openCodeStudio } from "@/lib/code-studio";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { api, openBot, type Action, type Bot } from "@/state/store";

export async function startBotBuilder(dispatch: (action: Action) => void, showThreads: boolean, studio: boolean): Promise<void> {
  const response = await api<{ bot: Bot }>("/api/bot-builder", { method: "POST", body: "{}" });
  dispatch({ type: "botPatched", bot: response.bot });
  openBot(dispatch, response.bot, showThreads);
  openCodeStudio(studio ? response.bot.id : null);
  showToolsOverlay(null);
}
