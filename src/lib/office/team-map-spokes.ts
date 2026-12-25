import type { TeamMapEdge } from "../team-map";
import type { RowStatus } from "./status";
import type { BotRow } from "./team-map-work";

export type SpokeTone = "idle" | "working" | "waiting" | "attention" | "failed";

export interface SpokeWork {
  tone: SpokeTone;
  /** The task the Chief handed over, or the state of a hand-off whose task the reader isn't given. */
  label?: { task: string } | { edge: "running" | "queued" };
}

const TONE: Partial<Record<RowStatus, SpokeTone>> = { "needs-you": "attention", quiet: "attention", failed: "failed", working: "working", waiting: "waiting" };

/** What flows between a Chief and one member: the most pressing row the Chief handed over, else a live hand-off. */
export function spokeWork(chiefId: string, memberId: string, rows: readonly BotRow[] = [], edges: readonly TeamMapEdge[] = []): SpokeWork {
  const handed = rows.find(({ row }) => row.handedBy?.botId === chiefId);
  if (handed) return { tone: TONE[handed.status] ?? "idle", label: { task: handed.row.task } };
  const edge = edges.find((each) => each.state !== "connected"
    && ((each.sourceBotId === chiefId && each.targetBotId === memberId) || (each.sourceBotId === memberId && each.targetBotId === chiefId)));
  return edge && edge.state !== "connected" ? { tone: edge.state === "running" ? "working" : "waiting", label: { edge: edge.state } } : { tone: "idle" };
}
