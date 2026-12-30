import { OFFICE_RANGES, type OfficePlan, type OfficeRange } from "../../shared/office-work.ts";
import { COLLABORATIONS_SHOWN, PAST_COLLABORATIONS_SHOWN, type TeamMapView } from "../../shared/team-map.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import type { Coordinator } from "../coordinator.ts";
import { OFFICE_REACH } from "../office-work/range.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { Store } from "../store.ts";
import { teamMapHealth } from "../team-map-health.ts";
import { directedLines } from "../team-map-lines.ts";
import { teamMapTasks } from "../team-map-tasks.ts";
import { jobRowLookups } from "./jobs.ts";
import { PASS, type RouteHandler } from "./table.ts";
import { createVersionedReads, readerKey } from "./versioned-read.ts";

export interface TeamMapRouteDeps {
  store: Pick<Store, "bots" | "groups" | "bot" | "taskByThread" | "groupTaskByThread">;
  coordinator: Pick<Coordinator, "liveEdges" | "inThread" | "office">;
  viewerFor(auth: RequestAuth): Viewer;
  visibleTo(viewer: Viewer): VisibleSet;
  lastRowAt(threadId: string): number | undefined;
  planOf(threadId: string, from: number): OfficePlan | undefined;
  /** When the bot entered the state it is in now. */
  stateSince?(botId: string): number | undefined;
  /** Moves whenever anything the map is made of may have changed. */
  generation(): number;
  now?: () => number;
}

interface MapAsk {
  range: OfficeRange;
  past: boolean;
  since?: number;
}

function mapAsk(params: URLSearchParams): MapAsk | string {
  const asked = params.get("range");
  const range = asked === null ? "all" : OFFICE_RANGES.find((known) => known === asked);
  if (!range) return `range must be one of ${OFFICE_RANGES.join(", ")}`;
  const past = params.get("past");
  if (past !== null && past !== "0" && past !== "1") return "past must be 0 or 1";
  const since = params.get("since");
  if (since === null) return { range, past: past === "1" };
  const value = Number(since);
  if (!/^\d+$/.test(since) || !Number.isSafeInteger(value)) return "since must be a time in epoch milliseconds";
  return { range, past: past === "1", since: value };
}

// Security invariant: prompts and replies never leave their transcripts. The map is ids, relationships, labels, counts and
// timestamps, plus a bot's current conversation title and plan progress for a reader who may open that conversation.
export function createTeamMapRoutes(deps: TeamMapRouteDeps): RouteHandler {
  const { store, coordinator } = deps;
  const now = deps.now ?? Date.now;
  const lookups = jobRowLookups(store);
  const reads = createVersionedReads({ generation: deps.generation, now });
  return async ({ req, url, path, method, auth, res, json }) => {
    if (method !== "GET" || path !== "/api/team-map") return PASS;
    const ask = mapAsk(url.searchParams);
    if (typeof ask === "string") return json(res, 400, { error: ask });
    const viewer = deps.viewerFor(auth);
    reads.answer({ req, res, json }, {
      key: JSON.stringify([readerKey(auth, viewer), ask.range, ask.past, ask.since ?? null]),
      compute: () => teamMap(viewer, ask, now()),
    });
  };

  function teamMap(viewer: Viewer, ask: MapAsk, at: number): TeamMapView {
    const visible = deps.visibleTo(viewer);
    const open = (threadId: string) => visible.thread(threadId);
    const shown = store.bots.filter((bot) => !bot.hidden && visible.bot(bot.id));
    const mapped = new Set(shown.map((bot) => bot.id));
    const from = at - OFFICE_REACH[ask.range].windowMs;
    const since = ask.since === undefined ? undefined : Math.max(ask.since, at - OFFICE_REACH.all.windowMs);
    const chats = store.groups
      .filter((group) => group.dm === true && group.memberIds.length === 2 && group.memberIds.every((botId) => mapped.has(botId)))
      .map((group) => ({
        groupId: group.id,
        botIds: [group.memberIds[0], group.memberIds[1]] as [string, string],
        lastAt: deps.lastRowAt(group.threadId) ?? group.createdAt,
      }))
      .filter((chat) => ask.past || chat.lastAt >= from)
      .sort((a, b) => b.lastAt - a.lastAt);
    const cap = ask.past ? PAST_COLLABORATIONS_SHOWN : COLLABORATIONS_SHOWN;
    const handoffs = coordinator.liveEdges()
      .filter((edge) => mapped.has(edge.sourceBotId) && mapped.has(edge.targetBotId) && (!edge.groupId || visible.group(edge.groupId)));
    const links = (state: "queued" | "running") =>
      handoffs.flatMap(({ state: edgeState, ...link }) => edgeState === state ? [link] : []);
    const tasks = teamMapTasks({
      bots: shown, visible: open, planOf: deps.planOf,
      workSince: (task) => coordinator.inThread(task.threadId, { open: true })[0]?.createdAt ?? task.turnStartedAt ?? task.createdAt,
    });
    const health = teamMapHealth({
      bots: shown, rows: coordinator.office(Math.min(from, since ?? from)), from, ...(since !== undefined ? { since } : {}),
      open, stateSince: (botId) => deps.stateSince?.(botId), activityOf: lookups.activityOf,
    });
    return {
      range: ask.range,
      collaborations: chats.slice(0, cap), ...(chats.length > cap ? { moreCollaborations: chats.length - cap } : {}),
      queued: links("queued"), running: links("running"), lines: directedLines(handoffs, open),
      bots: health.bots, ...(health.sinceLooked ? { sinceLooked: health.sinceLooked } : {}),
      tasks,
    };
  }
}
