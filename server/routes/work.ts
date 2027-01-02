import { OFFICE_RANGES, type OfficeRange, type OfficeWorkView } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import { answerAsleep, backgroundWhileAsleep } from "../cloud-power.ts";
import type { Coordinator } from "../coordinator.ts";
import type { OfficeWorkInput, PlanReader } from "../office-work/input.ts";
import { rememberEndedPlans } from "../office-work/plan-cache.ts";
import { OFFICE_REACH, officeRange } from "../office-work/range.ts";
import { officeWork } from "../office-work.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { Store } from "../store.ts";
import { jobRowLookups } from "./jobs.ts";
import { PASS, type RouteHandler } from "./table.ts";
import { createVersionedReads, readerKey } from "./versioned-read.ts";

export interface WorkRouteDeps {
  store: Pick<Store, "bot" | "taskByThread" | "groupTaskByThread" | "activePath">;
  coordinator: Pick<Coordinator, "office">;
  viewerFor(auth: RequestAuth): Viewer;
  visibleTo(viewer: Viewer): VisibleSet;
  planOf: PlanReader;
  /** Whether this reader may settle the card asked in that conversation; everyone who sees it when absent. */
  mayAnswer?(auth: RequestAuth, threadId: string, requestId: string): boolean;
  /** Moves whenever anything the board is made of may have changed. */
  generation(): number;
  reviews?: Pick<OfficeWorkInput, "reviewOf" | "fixOf" | "checkOf">;
  workflowOf?: OfficeWorkInput["workflowOf"];
  now?: () => number;
}

export function createWorkRoutes(deps: WorkRouteDeps): RouteHandler {
  const now = deps.now ?? Date.now;
  const lookups = jobRowLookups(deps.store);
  const planOf = rememberEndedPlans(deps.planOf);
  const reads = createVersionedReads({ generation: deps.generation, now });
  return async ({ req, url, path, method, auth, res, json }) => {
    if (method !== "GET" || path !== "/api/work") return PASS;
    if (backgroundWhileAsleep(path, req.headers)) return answerAsleep(res, json);
    const range = officeRange(url.searchParams.get("range"));
    if (!range) return json(res, 400, { error: `range must be one of ${OFFICE_RANGES.join(", ")}` });
    const viewer = deps.viewerFor(auth);
    reads.answer({ req, res, json }, {
      key: JSON.stringify([readerKey(auth, viewer), range]),
      compute: () => board(auth, viewer, range, now()),
      versioned: (view) => ({ ...view, now: 0 }),
      stamp: (view, at) => ({ ...view, now: at }),
    });
  };

  function board(auth: RequestAuth, viewer: Viewer, range: OfficeRange, at: number): OfficeWorkView {
    const visible = deps.visibleTo(viewer);
    const paths = new Map<string, ReturnType<typeof deps.store.activePath>>();
    return officeWork({
      now: at, range, rows: deps.coordinator.office(at - OFFICE_REACH[range].windowMs), ...lookups,
      visible: (threadId) => visible.thread(threadId), planOf,
      departmentOf: (botId) => deps.store.bot(botId)?.section,
      pathOf: (threadId) => {
        const path = paths.get(threadId) ?? deps.store.activePath(threadId);
        paths.set(threadId, path);
        return path;
      },
      mayAnswer: (threadId, requestId) => deps.mayAnswer?.(auth, threadId, requestId) ?? true,
      ...(deps.reviews?.reviewOf ? { reviewOf: deps.reviews.reviewOf } : {}),
      ...(deps.reviews?.fixOf ? { fixOf: deps.reviews.fixOf } : {}),
      ...(deps.reviews?.checkOf ? { checkOf: deps.reviews.checkOf } : {}),
      ...(deps.workflowOf ? { workflowOf: deps.workflowOf } : {}),
    });
  }
}
