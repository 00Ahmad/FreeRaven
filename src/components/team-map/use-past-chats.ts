import { useCallback, useState } from "react";

export const PAST_CHATS_KEY = "fr-team-map-past-chats";

function storage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

/** Whether the map draws past two-bot chats as lines, kept between visits. */
export function usePastChats(): [shown: boolean, choose: (shown: boolean) => void] {
  const [shown, setShown] = useState(() => { try { return storage()?.getItem(PAST_CHATS_KEY) === "1"; } catch { return false; } });
  const choose = useCallback((next: boolean) => {
    setShown(next);
    try { storage()?.setItem(PAST_CHATS_KEY, next ? "1" : "0"); } catch { /* A full or blocked store keeps the choice for this visit. */ }
  }, []);
  return [shown, choose];
}
