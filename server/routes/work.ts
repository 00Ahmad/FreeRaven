import type { OfficePlan } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import { answerAsleep, backgroundWhileAsleep } from "../cloud-power.ts";
import type { Coordinator } from "../coordinator.ts";
import { OFFICE_WINDOW_MS, officeWork } from "../office-work.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { Store } from "../store.ts";
import { jobRowLookups } from "./jobs.ts";
import { PASS, type RouteHandler } from "./table.ts";

export interface WorkRouteDeps {
  store: Pick<Store, "bot" | "taskByThread" | "groupTaskByThread">;
  coordinator: Pick<Coordinator, "office">;
  viewerFor(auth: RequestAuth): Viewer;
  visibleTo(viewer: Viewer): VisibleSet;
  planOf(threadId: string, from: number, until?: number): OfficePlan | undefined;
  now?: () => number;
}

export function createWorkRoutes(deps: WorkRouteDeps): RouteHandler {
  const now = deps.now ?? Date.now;
  const lookups = jobRowLookups(deps.store);
  return async ({ req, path, method, auth, res, json }) => {
    if (method !== "GET" || path !== "/api/work") return PASS;
    if (backgroundWhileAsleep(path, req.headers)) return answerAsleep(res, json);
    const visible = deps.visibleTo(deps.viewerFor(auth));
    const at = now();
    return json(res, 200, officeWork({
      now: at, rows: deps.coordinator.office(at - OFFICE_WINDOW_MS), ...lookups,
      visible: (threadId) => visible.thread(threadId), planOf: deps.planOf,
    }));
  };
}
