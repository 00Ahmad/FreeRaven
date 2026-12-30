import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import type { MapNode } from "./project-map-layout";
import { isCurrentRow } from "./status";
import { finishedStage } from "./work-board";
import { KEEP_ALL, listedRows, type KeepRow } from "./work-list";

export type StatusChip = "needs-you" | "working" | "failed" | "qa" | "done" | "approved";

export const STATUS_CHIPS: readonly StatusChip[] = ["needs-you", "working", "failed", "qa", "done", "approved"];

export interface OfficeFilter {
  query: string;
  chips: readonly StatusChip[];
}

export const NO_FILTER: OfficeFilter = { query: "", chips: [] };

export const isFiltering = (filter: OfficeFilter): boolean => filter.query.trim() !== "" || filter.chips.length > 0;

/** The chip a row is counted under, matching the Board column it sits in. Open work that waits on a teammate is still
 * being worked on. */
export function chipOf(row: OfficeWorkRow): StatusChip | undefined {
  if (!isCurrentRow(row)) return undefined;
  const stage = finishedStage(row);
  if (stage) return stage;
  return row.state === "needs-you" || row.state === "failed" ? row.state : "working";
}

const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Every word of the query appears somewhere in the texts, ignoring case and accents. */
export function textMatches(query: string, ...texts: ReadonlyArray<string | undefined>): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = fold(texts.filter(Boolean).join("\n"));
  return words.every((word) => haystack.includes(word));
}

const chipAllowed = (filter: OfficeFilter, row: OfficeWorkRow): boolean => {
  if (!filter.chips.length) return true;
  const chip = chipOf(row);
  return chip !== undefined && filter.chips.includes(chip);
};

/** A row stays when its chip is picked and the words name its bot, its task or its goal. */
export const rowMatches = (filter: OfficeFilter, row: OfficeWorkRow, goal?: Pick<OfficeGoal, "title">): boolean =>
  chipAllowed(filter, row) && textMatches(filter.query, row.botName, row.task, goal?.title);

export const keepMatching = (filter: OfficeFilter): KeepRow =>
  isFiltering(filter) ? (row, goal) => rowMatches(filter, row, goal) : KEEP_ALL;

export const goalMatches = (filter: OfficeFilter, goal: OfficeGoal, department: string | null): boolean =>
  listedRows(goal, department).some((row) => rowMatches(filter, row, goal));

/** A bot on the team map stays when one of its rows has a picked chip, and the words name it or one of its rows. */
export function botMatches(filter: OfficeFilter, name: string, rows: ReadonlyArray<{ row: OfficeWorkRow; goal?: Pick<OfficeGoal, "title"> }>): boolean {
  if (filter.chips.length && !rows.some(({ row }) => chipAllowed(filter, row))) return false;
  if (textMatches(filter.query, name)) return true;
  return rows.some(({ row, goal }) => chipAllowed(filter, row) && textMatches(filter.query, row.task, goal?.title));
}

/** A card on the project map stays when its task, the goal's lead or one of the finished rows folded into it matches. */
export function mapNodeMatches(filter: OfficeFilter, node: MapNode): boolean {
  switch (node.kind) {
    case "task": return rowMatches(filter, node.row, node.goal);
    case "goal": return node.lead ? rowMatches(filter, node.lead, node.goal) : !filter.chips.length && textMatches(filter.query, node.goal.title);
    case "finished": return node.rows.some((row) => rowMatches(filter, row));
    case "single": return rowMatches(filter, node.row);
  }
}

/** The cards find keeps lit on the project map: those that match, and every goal card with a match among its cards. Every
 * matching card is stepped to, a folded "done" card once however many of its rows match, goal by goal and column by column. */
export function mapFindResult(filter: OfficeFilter, nodes: readonly MapNode[]): { kept: MapNode[]; steps: MapNode[] } {
  const matching = nodes.filter((node) => mapNodeMatches(filter, node));
  const lit = new Set(matching.map((node) => node.goalId));
  const goalOrder = new Map<string, number>();
  nodes.forEach((node, index) => { if (!goalOrder.has(node.goalId)) goalOrder.set(node.goalId, index); });
  return {
    kept: nodes.filter((node) => matching.includes(node) || (node.kind === "goal" && lit.has(node.goalId))),
    steps: matching.toSorted((a, b) => goalOrder.get(a.goalId)! - goalOrder.get(b.goalId)! || a.x - b.x || a.y - b.y),
  };
}

/** How many rows of the department sit under each chip. */
export function chipCounts(goals: readonly OfficeGoal[], singles: readonly OfficeWorkRow[], department: string | null): Record<StatusChip, number> {
  const counts = Object.fromEntries(STATUS_CHIPS.map((chip) => [chip, 0])) as Record<StatusChip, number>;
  for (const row of [...goals.flatMap((goal) => listedRows(goal, department)), ...singles]) {
    const chip = chipOf(row);
    if (chip) counts[chip] += 1;
  }
  return counts;
}

export const toggleChip = (chips: readonly StatusChip[], chip: StatusChip): StatusChip[] =>
  chips.includes(chip) ? chips.filter((each) => each !== chip) : STATUS_CHIPS.filter((each) => each === chip || chips.includes(each));

/** The match at `cursor`, counting round in either direction. */
export const matchAt = <T>(matches: readonly T[], cursor: number): T | undefined =>
  matches.length ? matches[((cursor % matches.length) + matches.length) % matches.length] : undefined;
