import { useCallback, useRef, useState } from "react";

import type { PeerTalk } from "./bot-talk";

/** A bot talk shown in place of what a beside pane holds (`scope`: the thread it shows), until Back; another thread
 * drops it. Back gives focus to the View exchange that opened it. */
export function usePanePeerTalk(scope: string | undefined) {
  const [open, setOpen] = useState<{ scope: string | undefined; talk: PeerTalk } | null>(null);
  const opener = useRef<Element | null>(null);
  const show = useCallback((talk: PeerTalk) => {
    opener.current = document.activeElement;
    setOpen({ scope, talk });
  }, [scope]);
  const back = useCallback(() => {
    setOpen(null);
    const from = opener.current;
    if (from instanceof HTMLElement && from.isConnected) requestAnimationFrame(() => from.focus({ preventScroll: true }));
  }, []);
  return { talk: open && open.scope === scope ? open.talk : null, show, back };
}
