import type { MapNode } from "@/lib/office/project-map-layout";
import { FinishedNode } from "./FinishedNode";
import { GoalNode } from "./GoalNode";
import { SingleNode } from "./SingleNode";
import { TaskNode } from "./TaskNode";

export function MapNodeCard({ node, now, picked }: { node: MapNode; now: number; picked: boolean }) {
  switch (node.kind) {
    case "goal": return <GoalNode node={node} now={now} picked={picked} />;
    case "task": return <TaskNode node={node} now={now} picked={picked} />;
    case "finished": return <FinishedNode node={node} />;
    case "single": return <SingleNode node={node} now={now} picked={picked} />;
  }
}
