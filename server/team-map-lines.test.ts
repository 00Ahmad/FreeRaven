import { describe, expect, it } from "vitest";

import type { LiveHandoffEdge } from "./coordinator.ts";
import { directedLines } from "./team-map-lines.ts";

const edge = (sourceBotId: string, targetBotId: string, state: LiveHandoffEdge["state"], threadId: string): LiveHandoffEdge =>
  ({ sourceBotId, targetBotId, state, threadId });

describe("directedLines", () => {
  it("keeps A to B apart from B to A, counting what runs and what queues, the busiest first", () => {
    expect(directedLines([
      edge("a", "b", "queued", "q1"), edge("b", "a", "running", "r1"), edge("a", "b", "queued", "q2"),
      edge("b", "a", "running", "r2"), edge("c", "a", "queued", "q3"),
    ], () => true)).toEqual([
      { sourceBotId: "b", targetBotId: "a", running: 2, queued: 0, threadId: "r1" },
      { sourceBotId: "a", targetBotId: "b", running: 0, queued: 2, threadId: "q1" },
      { sourceBotId: "c", targetBotId: "a", running: 0, queued: 1, threadId: "q3" },
    ]);
  });

  it("names a running conversation before a queued one, and none the reader may not open", () => {
    const edges = [edge("a", "b", "queued", "q"), edge("a", "b", "running", "secret"), edge("a", "b", "running", "r")];
    expect(directedLines(edges, () => true)[0].threadId).toBe("secret");
    expect(directedLines(edges, (threadId) => threadId !== "secret")[0].threadId).toBe("r");
    expect(directedLines(edges, (threadId) => threadId === "q")[0].threadId).toBe("q");
    expect(directedLines(edges, () => false)[0]).toEqual({ sourceBotId: "a", targetBotId: "b", running: 2, queued: 1 });
  });

  it("is empty with nothing live", () => {
    expect(directedLines([], () => true)).toEqual([]);
  });
});
