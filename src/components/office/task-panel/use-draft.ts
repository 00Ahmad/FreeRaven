import { useCallback, useSyncExternalStore } from "react";

import { draftOf, giveBackDraft, takeDraft, typeDraft, watchDrafts, type Draft, type DraftField } from "@/lib/office/task-details-drafts";
import type { Action } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";

export interface DraftSend extends Draft {
  type: (text: string) => void;
  send: () => boolean;
}

export function useDraft(rowId: string, field: DraftField, actionFor: (text: string) => Action | undefined, onFailed?: () => void): DraftSend {
  const dispatch = useStoreDispatch();
  const draft = useSyncExternalStore(watchDrafts, () => draftOf(rowId, field), () => draftOf(rowId, field));
  const type = useCallback((text: string) => typeDraft(rowId, field, text), [rowId, field]);
  const send = () => {
    const action = actionFor(draft.text);
    if (!action || (action.type !== "send" && action.type !== "decideRequest")) return false;
    const text = takeDraft(rowId, field);
    const onError = (reason?: string) => { giveBackDraft(rowId, field, text, reason); onFailed?.(); };
    dispatch({ ...action, onError });
    return true;
  };
  return { ...draft, type, send };
}
