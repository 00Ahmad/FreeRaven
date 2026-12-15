import type { PeerLine } from "@/lib/peer-message";
import type { HandoffExchange } from "../HandoffExchange";

export interface PeerTalk {
  peer: PeerLine;
  botId: string;
  botName: string;
}

export type BotTalk = { kind: "handoff"; exchange: HandoffExchange } | ({ kind: "peer" } & PeerTalk);

export const botTalkKey = (talk: BotTalk): string =>
  talk.kind === "handoff" ? `handoff:${talk.exchange.id ?? talk.exchange.threadId}` : `peer:${talk.peer.botId ?? talk.peer.name}`;
