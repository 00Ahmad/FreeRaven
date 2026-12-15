import { describe, expect, it } from "vitest";

import type { OfficePlan } from "../shared/office-work.ts";
import type { TaskRecord } from "./store.ts";
import { currentTask, teamMapTasks, type TeamMapTasksInput } from "./team-map-tasks.ts";

const task = (threadId: string, patch: Partial<TaskRecord> = {}) =>
  ({ threadId, title: `Title of ${threadId}`, createdAt: 1_000, ...patch }) as TaskRecord;
const plan: OfficePlan = { steps: [{ text: "One", state: "done" }, { text: "Two", state: "doing" }, { text: "Three", state: "todo" }], done: 1, total: 3 };

function input(patch: Partial<TeamMapTasksInput> = {}): TeamMapTasksInput {
  return {
    bots: [
      { id: "writer", tasks: [task("t-old", { busy: true, turnStartedAt: 2_000 }), task("t-new", { busy: true, turnStartedAt: 3_000 }), task("t-idle")] },
      { id: "designer", tasks: [task("t-ask", { activity: "waiting-on-you", title: "  Pick the colours  " })] },
      { id: "scout", tasks: [task("t-done")] },
    ],
    visible: () => true, workSince: (t) => t.turnStartedAt ?? t.createdAt, planOf: () => undefined, ...patch,
  };
}

describe("what each bot on the Team map is on", () => {
  it("names each bot's newest current conversation, and nothing for a bot at rest", () => {
    expect(teamMapTasks(input())).toEqual([
      { botId: "writer", threadId: "t-new", task: "Title of t-new" },
      { botId: "designer", threadId: "t-ask", task: "Pick the colours" },
    ]);
  });

  it("lists a task only for a reader who may open that conversation", () => {
    const tasks = teamMapTasks(input({ visible: (threadId) => threadId !== "t-new" }));
    expect(tasks.map((t) => t.botId)).toEqual(["designer"]);
    expect(JSON.stringify(tasks)).not.toContain("t-new");
    expect(teamMapTasks(input({ visible: () => false }))).toEqual([]);
  });

  it("gives the plan's progress from when the open work began, and never reads a plan it would not show", () => {
    const asked: Array<[string, number]> = [];
    const tasks = teamMapTasks(input({
      visible: (threadId) => threadId !== "t-ask",
      planOf: (threadId, from) => { asked.push([threadId, from]); return plan; },
    }));
    expect(tasks).toEqual([{ botId: "writer", threadId: "t-new", task: "Title of t-new", plan: { done: 1, total: 3 } }]);
    expect(asked).toEqual([["t-new", 3_000]]);
  });

  it("names nothing for a conversation without a title, or archived", () => {
    expect(teamMapTasks(input({ bots: [{ id: "a", tasks: [task("t", { busy: true, title: " " })] }] }))).toEqual([]);
    expect(teamMapTasks(input({ bots: [{ id: "a", tasks: [task("t", { busy: true, archivedAt: 5 })] }] }))).toEqual([]);
  });
});

describe("a bot's current conversation", () => {
  it("is the newest one working, waiting on the person or parked on a computer", () => {
    expect(currentTask([task("a", { activity: "parked.computer", turnStartedAt: 5 }), task("b", { busy: true, turnStartedAt: 4 })])?.threadId).toBe("a");
    expect(currentTask([task("a", { activity: "idle" })])).toBeUndefined();
    expect(currentTask()).toBeUndefined();
  });
});
