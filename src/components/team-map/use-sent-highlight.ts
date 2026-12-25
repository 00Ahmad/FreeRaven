import { useCallback, useEffect, useRef, useState } from "react";

/** How long a card acknowledges a message sent from the map; its border fades within this. */
const SENT_HIGHLIGHT_MS = 1_400;

export function useSentHighlight() {
  const [sent, setSent] = useState<{ botIds: string[]; key: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const acknowledge = useCallback((botIds: string[]) => {
    window.clearTimeout(timer.current);
    setSent((previous) => ({ botIds, key: (previous?.key ?? 0) + 1 }));
    timer.current = window.setTimeout(() => setSent(null), SENT_HIGHLIGHT_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { sent, acknowledge };
}
