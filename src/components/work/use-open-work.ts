import { useCallback } from "react";

import { useShowThreads } from "@/lib/thread-preferences";
import { openThread } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";

export function useOpenWork(): (target: { botId: string; threadId: string }) => void {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  return useCallback((target) => { openThread(store.dispatch, target, store.state(), showThreads); }, [store, showThreads]);
}
