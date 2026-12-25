export type DraftField = "answer" | "message";

export interface Draft {
  text: string;
  failed?: string;
}

const EMPTY: Draft = { text: "" };
const drafts = new Map<string, Map<DraftField, Draft>>();
const listeners = new Set<() => void>();

function put(rowId: string, field: DraftField, draft: Draft): void {
  const fields = drafts.get(rowId) ?? new Map<DraftField, Draft>();
  if (draft.text) fields.set(field, draft);
  else fields.delete(field);
  if (fields.size) drafts.set(rowId, fields);
  else drafts.delete(rowId);
  for (const listener of listeners) listener();
}

export const draftOf = (rowId: string, field: DraftField): Draft => drafts.get(rowId)?.get(field) ?? EMPTY;

export const typeDraft = (rowId: string, field: DraftField, text: string): void => put(rowId, field, { ...draftOf(rowId, field), text });

export function takeDraft(rowId: string, field: DraftField): string {
  const { text } = draftOf(rowId, field);
  put(rowId, field, EMPTY);
  return text;
}

export function giveBackDraft(rowId: string, field: DraftField, text: string, reason = ""): void {
  const since = draftOf(rowId, field).text;
  put(rowId, field, { text: since ? `${text}\n${since}` : text, failed: reason });
}

export function openDrafts(rowId: string): void {
  for (const [id, fields] of drafts) {
    if (id === rowId) continue;
    for (const [field, draft] of fields) if (draft.failed === undefined) put(id, field, EMPTY);
  }
}

export function watchDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
