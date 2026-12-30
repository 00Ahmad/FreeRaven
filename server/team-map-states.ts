import type { BotActivity } from "../shared/wire.ts";
import type { BotRecord, Store } from "./store.ts";

type StateBot = Pick<BotRecord, "id" | "activity" | "busy" | "tasks">;

/** The state a bot's card shows: a bot idle by its own conversations but busy in a room is working. */
export function mapState(bot: Pick<BotRecord, "activity" | "busy">): BotActivity {
  const activity = bot.activity ?? "idle";
  return activity === "idle" && bot.busy ? "working" : activity;
}

/** When the newest message in any of `bot`'s conversations was written, of those `open` passes. */
export function lastActiveAt(bot: Pick<BotRecord, "tasks">, open: (threadId: string) => boolean): number | undefined {
  let newest: number | undefined;
  for (const task of bot.tasks ?? []) {
    if (!open(task.threadId)) continue;
    const at = task.updatedAt ?? task.createdAt;
    if (newest === undefined || at > newest) newest = at;
  }
  return newest;
}

/** What a state already held when the server started says about when it began. */
function startedAt(bot: StateBot, state: BotActivity): number | undefined {
  if (state === "working") {
    const starts = (bot.tasks ?? []).flatMap((task) => task.busy && task.turnStartedAt !== undefined ? [task.turnStartedAt] : []);
    return starts.length ? Math.min(...starts) : undefined;
  }
  return state === "idle" ? lastActiveAt(bot, () => true) : undefined;
}

export interface BotStates {
  /** When the bot entered the state it is in now. */
  since(botId: string): number | undefined;
  close(): void;
}

/** Remembers, in memory, when each bot entered its current state, from the store's own change events. */
export function createBotStates(deps: { store: Pick<Store, "onChange" | "bots" | "bot">; now?: () => number }): BotStates {
  const now = deps.now ?? Date.now;
  const held = new Map<string, { state: BotActivity; since: number | undefined }>();
  for (const bot of deps.store.bots) {
    const state = mapState(bot);
    held.set(bot.id, { state, since: startedAt(bot, state) });
  }

  const observe = (botId: string) => {
    const bot = deps.store.bot(botId);
    if (!bot) {
      held.delete(botId);
      return;
    }
    const state = mapState(bot);
    if (held.get(botId)?.state !== state) held.set(botId, { state, since: now() });
  };

  const stop = deps.store.onChange((change) => {
    if (change.type === "bot") observe(change.botId);
    else if (change.type === "bot.deleted") held.delete(change.botId);
  });

  return {
    since(botId) {
      const bot = deps.store.bot(botId);
      if (bot && held.get(botId)?.state !== mapState(bot)) observe(botId);
      return held.get(botId)?.since;
    },
    close: stop,
  };
}
