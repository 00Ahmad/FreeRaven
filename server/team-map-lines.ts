import type { TeamMapLine } from "../shared/team-map.ts";
import type { LiveHandoffEdge } from "./coordinator.ts";

/** The live hand-offs per direction, the busiest first. `open` decides whether a line may name its conversation. */
export function directedLines(edges: readonly LiveHandoffEdge[], open: (threadId: string) => boolean): TeamMapLine[] {
  const lines = new Map<string, TeamMapLine & { queuedThread?: string }>();
  for (const edge of edges) {
    const key = JSON.stringify([edge.sourceBotId, edge.targetBotId]);
    const line = lines.get(key) ?? { sourceBotId: edge.sourceBotId, targetBotId: edge.targetBotId, running: 0, queued: 0 };
    lines.set(key, line);
    const shown = open(edge.threadId) ? edge.threadId : undefined;
    if (edge.state === "running") {
      line.running += 1;
      if (shown && line.threadId === undefined) line.threadId = shown;
    } else {
      line.queued += 1;
      if (shown && line.queuedThread === undefined) line.queuedThread = shown;
    }
  }
  return [...lines.values()]
    .map(({ queuedThread, ...line }) => line.threadId === undefined && queuedThread !== undefined ? { ...line, threadId: queuedThread } : line)
    .sort((a, b) => b.running - a.running || b.queued - a.queued);
}
