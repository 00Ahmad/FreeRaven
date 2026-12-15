import type { OfficePlan } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import type { Coordinator } from "../coordinator.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { Store } from "../store.ts";
import { teamMapTasks } from "../team-map-tasks.ts";
import { PASS, type RouteHandler } from "./table.ts";

export interface TeamMapRouteDeps {
  store: Pick<Store, "bots" | "groups">;
  coordinator: Pick<Coordinator, "liveEdges" | "inThread">;
  viewerFor(auth: RequestAuth): Viewer;
  visibleTo(viewer: Viewer): VisibleSet;
  lastRowAt(threadId: string): number | undefined;
  planOf(threadId: string, from: number): OfficePlan | undefined;
}

// Security invariant: prompts and replies never leave their transcripts. The map is ids, relationships, labels and
// timestamps, plus a bot's current conversation title and plan progress for a reader who may open that conversation.
export function createTeamMapRoutes(deps: TeamMapRouteDeps): RouteHandler {
  const { store, coordinator } = deps;
  return async ({ path, method, auth, res, json }) => {
    if (method !== "GET" || path !== "/api/team-map") return PASS;
    const visible = deps.visibleTo(deps.viewerFor(auth));
    const shown = store.bots.filter((bot) => !bot.hidden && visible.bot(bot.id));
    const mapped = new Set(shown.map((bot) => bot.id));
    const collaborations = store.groups
      .filter((group) => group.dm === true && group.memberIds.length === 2 && group.memberIds.every((botId) => mapped.has(botId)))
      .map((group) => ({
        groupId: group.id,
        botIds: [group.memberIds[0], group.memberIds[1]] as [string, string],
        lastAt: deps.lastRowAt(group.threadId) ?? group.createdAt,
      }))
      .sort((a, b) => b.lastAt - a.lastAt);
    const handoffs = coordinator.liveEdges()
      .filter((edge) => mapped.has(edge.sourceBotId) && mapped.has(edge.targetBotId) && (!edge.groupId || visible.group(edge.groupId)));
    const links = (state: "queued" | "running") =>
      handoffs.flatMap(({ state: edgeState, ...link }) => edgeState === state ? [link] : []);
    const tasks = teamMapTasks({
      bots: shown, visible: (threadId) => visible.thread(threadId), planOf: deps.planOf,
      workSince: (task) => coordinator.inThread(task.threadId, { open: true })[0]?.createdAt ?? task.turnStartedAt ?? task.createdAt,
    });
    return json(res, 200, { collaborations, queued: links("queued"), running: links("running"), tasks });
  };
}
