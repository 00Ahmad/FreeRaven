import type { OfficeRange, TeamMapTask } from "../../shared/office-work";
import type { TeamMapBotHealth, TeamMapLine, TeamMapView } from "../../shared/team-map";
import { t } from "./i18n";

export interface TeamMapBot {
  id: string;
  name: string;
  hidden?: boolean;
  section?: string;
  chiefOfStaff?: boolean;
  busy?: boolean;
  activity?: "working" | "waiting-on-you" | "idle" | "no-signal" | "dead" | "parked.computer";
}

export type TeamMapSnapshot = Pick<TeamMapView, "collaborations" | "queued" | "running">
  & Partial<Pick<TeamMapView, "lines" | "bots" | "sinceLooked" | "moreCollaborations" | "tasks">>;

export interface TeamMapSection<T extends TeamMapBot = TeamMapBot> {
  key: string;
  name: string;
  chiefs: T[];
  members: T[];
}

export type TeamMapEdge = {
  sourceBotId: string;
  targetBotId: string;
  state: "running" | "queued" | "connected";
  reason?: string;
  groupId?: string;
  threadId?: string;
  lastAt?: number;
  /** Hand-offs on this line whose turn runs now, and those waiting theirs. */
  running?: number;
  queued?: number;
};

export interface TeamMapStatus {
  label: string;
  tone: "success" | "warning" | "danger" | "idle";
  /** Set when the line names the site the bot's browser shows; clicking the line opens that browser. */
  browsing?: string;
}

export const EMPTY_TEAM_MAP_SNAPSHOT: TeamMapSnapshot = {
  collaborations: [],
  queued: [],
  running: [],
  lines: [],
  bots: [],
};

/** The team map read: the office's range, past chats of any age when drawn, and what changed since `since`. */
export function teamMapPath(range: OfficeRange, past: boolean, since: number | null): string {
  const query = new URLSearchParams();
  if (range !== "all") query.set("range", range);
  if (past) query.set("past", "1");
  if (since !== null) query.set("since", String(since));
  const search = query.toString();
  return search ? `/api/team-map?${search}` : "/api/team-map";
}

export function buildTeamMapSections<T extends TeamMapBot>(bots: T[], names: string[] = []): TeamMapSection<T>[] {
  const sections = new Map<string, T[]>();
  for (const bot of bots) {
    if (bot.hidden) continue;
    const key = bot.section?.trim() || "";
    sections.set(key, [...(sections.get(key) ?? []), bot]);
  }
  for (const name of names) {
    const key = name.trim();
    if (key && !sections.has(key)) sections.set(key, []);
  }
  return [...sections].map(([key, sectionBots]) => ({
    key,
    name: key || t("teamSettings.general"),
    chiefs: sectionBots.filter((bot) => bot.chiefOfStaff),
    members: sectionBots.filter((bot) => !bot.chiefOfStaff),
  }));
}

function directedLines(snapshot: TeamMapSnapshot): TeamMapLine[] {
  if (snapshot.lines) return snapshot.lines;
  const lines = new Map<string, TeamMapLine>();
  const count = (handoff: TeamMapSnapshot["queued"][number], field: "running" | "queued") => {
    const key = `${handoff.sourceBotId}:${handoff.targetBotId}`;
    const line = lines.get(key) ?? { sourceBotId: handoff.sourceBotId, targetBotId: handoff.targetBotId, running: 0, queued: 0, threadId: handoff.threadId };
    lines.set(key, { ...line, [field]: line[field] + 1 });
  };
  for (const handoff of snapshot.running) count(handoff, "running");
  for (const handoff of snapshot.queued) count(handoff, "queued");
  return [...lines.values()];
}

/** One line per direction for live hand-offs, with how many run and wait on it; with `chats`, a plain line for each
 * two-bot chat between bots that hand nothing on to each other now. */
export function buildTeamMapEdges(bots: TeamMapBot[], snapshot: TeamMapSnapshot, chats = false): TeamMapEdge[] {
  const visible = new Set(bots.filter((bot) => !bot.hidden).map((bot) => bot.id));
  const pair = (a: string, b: string) => [a, b].sort().join(":");
  const live: TeamMapEdge[] = [];
  for (const line of directedLines(snapshot)) {
    if (!visible.has(line.sourceBotId) || !visible.has(line.targetBotId) || line.running + line.queued === 0) continue;
    const same = (handoff: { sourceBotId: string; targetBotId: string }) => handoff.sourceBotId === line.sourceBotId && handoff.targetBotId === line.targetBotId;
    const first = snapshot.running.find(same) ?? snapshot.queued.find(same);
    const reason = snapshot.queued.find((handoff) => same(handoff) && handoff.reason)?.reason;
    live.push({
      sourceBotId: line.sourceBotId,
      targetBotId: line.targetBotId,
      state: line.running ? "running" : "queued",
      running: line.running,
      queued: line.queued,
      ...(reason ? { reason } : {}),
      ...(first?.groupId ? { groupId: first.groupId } : {}),
      ...(line.threadId ? { threadId: line.threadId } : {}),
    });
  }
  const busy = new Set(live.map((edge) => pair(edge.sourceBotId, edge.targetBotId)));
  const past = chats ? snapshot.collaborations.flatMap(({ groupId, botIds: [sourceBotId, targetBotId], lastAt }): TeamMapEdge[] =>
    visible.has(sourceBotId) && visible.has(targetBotId) && !busy.has(pair(sourceBotId, targetBotId))
      ? [{ sourceBotId, targetBotId, state: "connected", groupId, lastAt }] : []) : [];
  const weight = (edge: TeamMapEdge) => (edge.running ?? 0) * 1000 + (edge.queued ?? 0);
  return [...live.sort((a, b) => weight(b) - weight(a)),
    ...past.sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0))];
}

/** What a live line says: what runs on it and how many wait. */
export function teamMapLineLabel({ state, running = state === "running" ? 1 : 0, queued = state === "queued" ? 1 : 0 }: Pick<TeamMapEdge, "state" | "running" | "queued">): string {
  if (running > 1) return queued ? t("canvas.edge.workingCountWaiting", { count: running, waiting: queued }) : t("canvas.edge.workingCount", { count: running });
  if (running === 1) return queued ? t("canvas.edge.workingWaiting", { count: queued }) : t("canvas.edge.working");
  return queued > 1 ? t("canvas.edge.waitingCount", { count: queued }) : t("canvas.edge.queued");
}

/** Bot id to how it is doing, for the cards. */
export function teamMapHealthByBot(snapshot: TeamMapSnapshot): ReadonlyMap<string, TeamMapBotHealth> {
  return new Map((snapshot.bots ?? []).map((health) => [health.botId, health]));
}

/** Since when the bot has been in the state its card shows; nothing when the server saw another state. */
export function statusSince(status: TeamMapStatus, health: TeamMapBotHealth | undefined): number | undefined {
  if (!health || health.state === "idle" || status.tone === "idle") return undefined;
  return teamMapStatus({ id: health.botId, name: "", activity: health.state }).tone === status.tone ? health.stateSince : undefined;
}

/** The departments as they look once `key` is gone: its bots in the unnamed department, as the server puts them. */
export function foldDepartment<T extends TeamMapBot>(sections: TeamMapSection<T>[], key: string | null): TeamMapSection<T>[] {
  const folded = key ? sections.find((section) => section.key === key) : undefined;
  if (!folded) return sections;
  const rest = sections.filter((section) => section !== folded);
  const general = rest.find((section) => section.key === "");
  const moved = { chiefs: [...(general?.chiefs ?? []), ...folded.chiefs], members: [...(general?.members ?? []), ...folded.members] };
  if (!moved.chiefs.length && !moved.members.length) return rest;
  return general ? rest.map((section) => section === general ? { ...general, ...moved } : section)
    : [...rest, { key: "", name: t("teamSettings.general"), ...moved }];
}

/** The card's one status line; a working bot whose browser shows `browsing` says so instead of plain "Working". */
export function teamMapStatus(bot: TeamMapBot, browsing?: string): TeamMapStatus {
  if (bot.activity === "waiting-on-you") return { label: t("needsYou.title"), tone: "warning" };
  if (bot.activity === "dead") return { label: t("canvas.status.dead"), tone: "danger" };
  if (bot.activity === "no-signal") return { label: t("canvas.status.noSignal"), tone: "danger" };
  if (bot.busy || bot.activity === "working") return browsing
    ? { label: t("canvas.browsing", { site: browsing }), tone: "success", browsing }
    : { label: t("canvas.status.working"), tone: "success" };
  return { label: t("canvas.status.ready"), tone: "idle" };
}

/** Bot id to what it is on now, for the cards; the server lists only conversations the reader may open. */
export function teamMapTaskByBot(snapshot: TeamMapSnapshot): Readonly<Record<string, TeamMapTask>> {
  return Object.fromEntries((snapshot.tasks ?? []).map((task) => [task.botId, task]));
}

export function teamMapBotCount(count: number): string {
  return count === 1 ? t("canvas.botCountOne") : t("canvas.botCount", { count });
}
