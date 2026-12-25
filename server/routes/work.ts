import { OFFICE_RANGES } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import { answerAsleep, backgroundWhileAsleep } from "../cloud-power.ts";
import type { Coordinator } from "../coordinator.ts";
import type { PlanReader } from "../office-work/input.ts";
import { rememberEndedPlans } from "../office-work/plan-cache.ts";
import { OFFICE_REACH, officeRange } from "../office-work/range.ts";
import { officeWork } from "../office-work.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { Store } from "../store.ts";
import { jobRowLookups } from "./jobs.ts";
import { PASS, type RouteHandler } from "./table.ts";

export interface WorkRouteDeps {
  store: Pick<Store, "bot" | "taskByThread" | "groupTaskByThread" | "activePath">;
  coordinator: Pick<Coordinator, "office">;
  viewerFor(auth: RequestAuth): Viewer;
  visibleTo(viewer: Viewer): VisibleSet;
  planOf: PlanReader;
  /** Whether this reader may settle the card asked in that conversation; everyone who sees it when absent. */
  mayAnswer?(auth: RequestAuth, threadId: string, requestId: string): boolean;
  now?: () => number;
}

export function createWorkRoutes(deps: WorkRouteDeps): RouteHandler {
  const now = deps.now ?? Date.now;
  const lookups = jobRowLookups(deps.store);
  const planOf = rememberEndedPlans(deps.planOf);
  return async ({ req, url, path, method, auth, res, json }) => {
    if (method !== "GET" || path !== "/api/work") return PASS;
    if (backgroundWhileAsleep(path, req.headers)) return answerAsleep(res, json);
    const range = officeRange(url.searchParams.get("range"));
    if (!range) return json(res, 400, { error: `range must be one of ${OFFICE_RANGES.join(", ")}` });
    const visible = deps.visibleTo(deps.viewerFor(auth));
    const at = now();
    const paths = new Map<string, ReturnType<typeof deps.store.activePath>>();
    return json(res, 200, officeWork({
      now: at, range, rows: deps.coordinator.office(at - OFFICE_REACH[range].windowMs), ...lookups,
      visible: (threadId) => visible.thread(threadId), planOf,
      departmentOf: (botId) => deps.store.bot(botId)?.section,
      pathOf: (threadId) => {
        const path = paths.get(threadId) ?? deps.store.activePath(threadId);
        paths.set(threadId, path);
        return path;
      },
      mayAnswer: (threadId, requestId) => deps.mayAnswer?.(auth, threadId, requestId) ?? true,
    }));
  };
}
