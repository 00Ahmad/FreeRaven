import { describe, expect, it } from "vitest";

import type { BotRecord, StoreChange } from "./store.ts";
import { createBotStates, lastActiveAt, mapState } from "./team-map-states.ts";

function fakeStore(initial: BotRecord[]) {
  let bots = initial;
  const listeners = new Set<(change: StoreChange) => void>();
  return {
    get bots() { return bots; },
    bot: (botId: string) => bots.find((bot) => bot.id === botId) ?? null,
    onChange(listener: (change: StoreChange) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(botId: string, fields: Partial<BotRecord>, announce = true) {
      bots = bots.map((bot) => bot.id === botId ? { ...bot, ...fields } : bot);
      if (announce) for (const listener of listeners) listener({ type: "bot", botId });
    },
    remove(botId: string) {
      bots = bots.filter((bot) => bot.id !== botId);
      for (const listener of listeners) listener({ type: "bot.deleted", botId });
    },
    listening: () => listeners.size,
  };
}

const bot = (id: string, fields: Record<string, unknown>) => ({ id, tasks: [], ...fields }) as unknown as BotRecord;

describe("map states", () => {
  it("keeps dead and no signal apart, and calls a bot busy in a room working", () => {
    expect(mapState({ activity: "dead", busy: false })).toBe("dead");
    expect(mapState({ activity: "no-signal", busy: true })).toBe("no-signal");
    expect(mapState({ activity: "idle", busy: true })).toBe("working");
    expect(mapState({ busy: false } as never)).toBe("idle");
  });

  it("takes the last-active time only from conversations the reader may open", () => {
    const tasks = [{ threadId: "a", createdAt: 10, updatedAt: 50 }, { threadId: "b", createdAt: 10, updatedAt: 90 }, { threadId: "c", createdAt: 70 }];
    expect(lastActiveAt({ tasks } as never, () => true)).toBe(90);
    expect(lastActiveAt({ tasks } as never, (threadId) => threadId !== "b")).toBe(70);
    expect(lastActiveAt({ tasks } as never, () => false)).toBeUndefined();
  });
});

describe("createBotStates", () => {
  it("starts from what the store already says, then stamps each change of state", () => {
    let now = 1000;
    const store = fakeStore([
      bot("worker", { busy: true, activity: "working", tasks: [{ threadId: "w1", busy: true, turnStartedAt: 300, createdAt: 1 }, { threadId: "w2", busy: true, turnStartedAt: 200, createdAt: 1 }] }),
      bot("rester", { activity: "idle", tasks: [{ threadId: "r", createdAt: 5, updatedAt: 400 }] }),
      bot("dead", { activity: "dead" }),
    ]);
    const states = createBotStates({ store, now: () => now });
    expect([states.since("worker"), states.since("rester"), states.since("dead")]).toEqual([200, 400, undefined]);

    now = 2000;
    store.set("rester", { activity: "working", busy: true });
    store.set("worker", { tasks: [] });
    expect(states.since("rester")).toBe(2000);
    expect(states.since("worker")).toBe(200);

    now = 3000;
    store.set("dead", { activity: "no-signal" }, false);
    expect(states.since("dead")).toBe(3000);
  });

  it("forgets a deleted bot and stops listening when closed", () => {
    const store = fakeStore([bot("a", { activity: "idle" })]);
    const states = createBotStates({ store, now: () => 5 });
    store.set("a", { activity: "dead" });
    expect(states.since("a")).toBe(5);
    store.remove("a");
    expect(states.since("a")).toBeUndefined();
    states.close();
    expect(store.listening()).toBe(0);
  });
});
