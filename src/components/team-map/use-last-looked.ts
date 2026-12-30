import { useCallback, useEffect, useState } from "react";

export const LAST_LOOKED_KEY = "fr-team-map-looked";

function storage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function readLooked(): number | null {
  try {
    const value = Number(storage()?.getItem(LAST_LOOKED_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch { return null; }
}

function writeLooked(at: number): void {
  try { storage()?.setItem(LAST_LOOKED_KEY, String(at)); } catch { /* A full or blocked store shows the strip again next visit. */ }
}

/** When the person last looked at the team map, as it stood when this visit began; null on a first visit. Leaving the
 * page or putting the strip away counts as having looked now. */
export function useLastLooked(): { since: number | null; dismissed: boolean; dismiss: () => void } {
  const [since] = useState(readLooked);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const look = () => writeLooked(Date.now());
    window.addEventListener("pagehide", look);
    return () => { window.removeEventListener("pagehide", look); look(); };
  }, []);
  const dismiss = useCallback(() => { writeLooked(Date.now()); setDismissed(true); }, []);
  return { since, dismissed, dismiss };
}
