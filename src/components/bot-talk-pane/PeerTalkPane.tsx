import { useMemo } from "react";

import { t } from "@/lib/i18n";
import { peerExchange } from "@/lib/peer-message";
import type { Message } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { BesideAside } from "../beside-pane/BesideAside";
import { BesidePaneHeader } from "../beside-pane/BesidePaneHeader";
import { authorOf, PeerExchangeLines } from "../PeerExchange";
import type { PeerTalk } from "./bot-talk";

export const peerTalkTitle = ({ peer, botName }: PeerTalk): string => t("chat.peer.exchangeTitle", { peer: peer.name, bot: botName });

/** The exchange under the shared pane header, for a pane that is already beside the chat (a fork) to show in its place,
 * with Back to what it showed. */
export function PeerTalkBody({ talk, messages, onBack, backLabel, onClose }: {
  talk: PeerTalk;
  messages: readonly Message[];
  onBack?: () => void;
  backLabel?: string;
  onClose: () => void;
}) {
  const { peer, botId, botName } = talk;
  const bots = useStoreSelector((state) => state.bots);
  const lines = useMemo(() => peerExchange(messages, botId, peer), [messages, botId, peer]);
  return (
    <>
      <BesidePaneHeader title={peerTalkTitle(talk)} onBack={onBack} backLabel={backLabel} onClose={onClose} closeLabel={t("common.close")} />
      <PeerExchangeLines lines={lines} peerName={peer.name} peerBot={authorOf(bots, peer)} botName={botName} self={bots.find((b) => b.id === botId)} />
    </>
  );
}

export function PeerTalkPane({ talk, messages, onClose }: { talk: PeerTalk; messages: readonly Message[]; onClose: () => void }) {
  return (
    <BesideAside aria-label={peerTalkTitle(talk)} data-testid="peer-exchange">
      <PeerTalkBody talk={talk} messages={messages} onClose={onClose} />
    </BesideAside>
  );
}
