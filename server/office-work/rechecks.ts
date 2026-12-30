import type { Assignment } from "../runtime/types.ts";

/** A request started in a QA conversation, such as the person asking for a check again, read as another try of that
 * check: it joins the checked work's tree under that work, and takes the place of the check that failed. */
export function withRechecks(rows: readonly Assignment[], checkOf: (row: Assignment) => string | undefined): readonly Assignment[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const grafted = new Map<string, Assignment>();
  for (const row of rows) {
    if (row.parentId !== undefined) continue;
    const checked = byId.get(checkOf(row) ?? "");
    if (checked && checked.rootId !== row.id) grafted.set(row.id, checked);
  }
  if (!grafted.size) return rows;
  return rows.map((row) => {
    const checked = grafted.get(row.rootId);
    if (!checked) return row;
    return row.id === row.rootId ? { ...row, rootId: checked.rootId, parentId: checked.id, rework: true } : { ...row, rootId: checked.rootId };
  });
}
