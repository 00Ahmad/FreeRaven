import { useCallback, useEffect, useState, type ReactNode } from "react";

import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { useShareDialog } from "../bot-access/ShareBotButton";

function OpenedShare({ bot }: { bot: Bot }) {
  const share = useShareDialog(bot);
  useEffect(() => { share.open(); }, [share.open]);
  return <>{share.dialog}</>;
}

function BotShareFor({ botId }: { botId: string }) {
  const bot = useStoreSelector((state) => state.bots.find((candidate) => candidate.id === botId));
  return bot ? <OpenedShare bot={bot} /> : null;
}

export function useBotShareRequest(): { open: (botId: string) => void; dialog: ReactNode } {
  const [request, setRequest] = useState<{ botId: string; at: number } | null>(null);
  const open = useCallback((botId: string) => setRequest({ botId, at: Date.now() }), []);
  return { open, dialog: request && <BotShareFor key={`${request.botId}:${request.at}`} botId={request.botId} /> };
}
