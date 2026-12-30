/** The live-stream frame sent when what `GET /api/team-map` or `GET /api/work` answers may have changed. It names
 * nothing: every reader re-reads with `If-None-Match` and gets 304 when its own view is the same. Polling stays the
 * fallback for a stream that is down. */
export const WORK_CHANGED_FRAME = "work.changed";

export interface WorkChangedFrame {
  kind: typeof WORK_CHANGED_FRAME;
}
