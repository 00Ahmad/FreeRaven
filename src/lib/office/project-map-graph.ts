import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { isLeadRow, liveRows } from "./project-map-rows";
import { isOpenRow } from "./status";

export type MapLinkKind = "handed" | "needed" | "holding";

export interface MapLink {
  from: string;
  to: string;
  kind: MapLinkKind;
}

export interface MapGraphOptions {
  showFinished: boolean;
  attention: ReadonlySet<string>;
}

export interface GoalGraph {
  live: OfficeWorkRow[];
  tasks: OfficeWorkRow[];
  folded: OfficeWorkRow[];
  links: MapLink[];
  columns: Map<string, number>;
}

export const finishedVertex = (goal: Pick<OfficeGoal, "id">): string => `finished:${goal.id}`;

const isFinished = (row: OfficeWorkRow): boolean => row.state === "done" || row.state === "stopped";

function acyclicLinks() {
  const links: MapLink[] = [];
  const next = new Map<string, string[]>();
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      const id = queue.pop()!;
      if (id === to) return true;
      for (const each of next.get(id) ?? []) if (!seen.has(each)) { seen.add(each); queue.push(each); }
    }
    return false;
  };
  return {
    links,
    add(link: MapLink): void {
      if (reaches(link.to, link.from)) return;
      links.push(link);
      next.set(link.from, [...(next.get(link.from) ?? []), link.to]);
    },
  };
}

function longestPaths(start: string, links: readonly MapLink[]): Map<string, number> {
  const waiting = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const { from, to } of links) {
    waiting.set(to, (waiting.get(to) ?? 0) + 1);
    out.set(from, [...(out.get(from) ?? []), to]);
  }
  const columns = new Map([[start, 0]]);
  const queue = [start];
  for (let index = 0; index < queue.length; index++) {
    const from = queue[index]!;
    for (const to of out.get(from) ?? []) {
      columns.set(to, Math.max(columns.get(to) ?? 0, columns.get(from)! + 1));
      const left = waiting.get(to)! - 1;
      waiting.set(to, left);
      if (left === 0) queue.push(to);
    }
  }
  return columns;
}

export function goalGraph(goal: OfficeGoal, { showFinished, attention }: MapGraphOptions): GoalGraph {
  const live = liveRows(goal);
  const work = live.filter((row) => !isLeadRow(row, goal));
  const tasks = showFinished ? work : work.filter((row) => !isFinished(row));
  const folded = showFinished ? [] : work.filter(isFinished);
  const byId = new Map(work.map((row) => [row.id, row]));
  const shown = new Map(tasks.map((row) => [row.id, row]));

  const shownParent = (row: OfficeWorkRow): string => {
    const seen = new Set([row.id]);
    let id = row.parentId;
    while (id !== undefined && !shown.has(id) && !seen.has(id)) {
      seen.add(id);
      id = byId.get(id)?.parentId;
    }
    return id !== undefined && shown.has(id) && id !== row.id ? id : goal.id;
  };

  const { links, add } = acyclicLinks();
  for (const row of tasks) {
    const parent = shownParent(row);
    if (parent !== goal.id && !row.needs?.includes(parent)) add({ from: parent, to: row.id, kind: "handed" });
  }
  for (const row of tasks) {
    for (const id of row.needs ?? []) {
      const needed = shown.get(id);
      if (needed) add({ from: id, to: row.id, kind: isOpenRow(row) && isOpenRow(needed) && attention.has(needed.id) ? "holding" : "needed" });
    }
  }
  const reached = new Set(links.map((link) => link.to));
  const fromGoal = [...(folded.length ? [finishedVertex(goal)] : []), ...tasks.filter((row) => !reached.has(row.id)).map((row) => row.id)];
  const all = [...fromGoal.map((to): MapLink => ({ from: goal.id, to, kind: "handed" })), ...links];
  return { live, tasks, folded, links: all, columns: longestPaths(goal.id, all) };
}
