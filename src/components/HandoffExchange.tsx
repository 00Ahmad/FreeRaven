// A teammate's hand-off, read in the pane beside the asker's chat: the two bots' exchange, live, with no message box.
import { createContext, Fragment, use, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";
import { BotAvatar, InitialsAvatar } from "./Avatar";
import { BotExchangeStatus } from "./BotExchangeLine";
import { ChatMarkdown } from "./ChatMarkdown";
import { DaySeparator } from "./DaySeparator";
import { ClusterLabel } from "./RoomClusterLabel";
import { joinedCorners, SIMPLE_BOT_BUBBLE, SIMPLE_BUBBLE_MAX, SIMPLE_STACKED, SIMPLE_USER_BUBBLE } from "./chat-bubble";
import { exchangeLines } from "@/lib/bot-exchanges";
import { setBotTalkOpen } from "@/lib/bot-talk-open";
import { cn } from "@/lib/cn";
import { conversationRows, handoffTranscript, LOADING_TRANSCRIPT, type ConversationRow, type ConversationSpeaker } from "@/lib/handoff-conversation";
import { intlLocale, t } from "@/lib/i18n";
import { listenLiveFrames } from "@/lib/live-events";
import { localDay } from "@/lib/transcript-derivations";
import { BotExchangesContext, latestPersonTurn, useBotExchanges, useEarlierExchange } from "@/lib/use-bot-exchanges";
import { loadFullThread } from "@/state/message-history";
import { visibleMessages } from "@/state/snapshot-navigation";
import type { Bot, Message } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { BesideAside } from "./beside-pane/BesideAside";
import { BesidePaneHeader } from "./beside-pane/BesidePaneHeader";
import { botTalkKey, type BotTalk, type PeerTalk } from "./bot-talk-pane/bot-talk";
import { PeerTalkPane } from "./bot-talk-pane/PeerTalkPane";
import { useChatSide } from "./bot-talk-pane/use-chat-side";
import { useGiveWay } from "./bot-talk-pane/use-give-way";
import { OpenPeerTalkContext } from "./PeerExchange";

type Named = ConversationSpeaker & { botId: string };

export interface HandoffExchange {
  asker: Named;
  helper: Named;
  /** The helper's work thread the hand-off went to. */
  threadId: string;
  /** The hand-off, when the view is for one exchange: only its own lines show, and it can be stopped. */
  id?: string;
  /** When its "Sent to" row was written, for a hand-off from an earlier request. */
  sentAt?: number;
  /** When its "Sent to" row last saw it end: the bound on its lines if the server no longer has the hand-off. */
  endedAt?: number;
}

/** Opens a hand-off's exchange in the pane beside the chat it is in. Null where no chat column hosts one (a room, the side
 * panel): a hand-off line there opens the helper's thread instead. */
export const OpenExchangeContext = createContext<((exchange: HandoffExchange) => void) | null>(null);

/** The main chat column and the pane beside it where a talk between two bots opens (a teammate's hand-off, or another
 * bot's request), taking that side from any other pane, and giving it back when another one opens. */
export function HandoffExchangeHost({ bot, children }: { bot: Bot; children: ReactNode }) {
  const chat = `${bot.id}:${bot.threadId}`;
  const [open, setOpen] = useState<{ chat: string; talk: BotTalk } | null>(null);
  if (open && open.chat !== chat) setOpen(null);
  const side = useChatSide();
  const clearSide = useRef(side.clear);
  clearSide.current = side.clear;
  const opener = useRef<Element | null>(null);
  const openTalk = useCallback((talk: BotTalk) => {
    clearSide.current();
    opener.current = document.activeElement;
    setOpen({ chat, talk });
  }, [chat]);
  const openExchange = useCallback((exchange: HandoffExchange) => openTalk({ kind: "handoff", exchange }), [openTalk]);
  const openPeer = useCallback((peer: PeerTalk) => openTalk({ kind: "peer", ...peer }), [openTalk]);
  const close = useCallback(() => {
    setOpen(null);
    const from = opener.current;
    if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
  }, []);
  const talk = open?.chat === chat ? open.talk : null;
  const talking = talk !== null;
  useGiveWay(talking, side.taken, close);
  useEffect(() => {
    setBotTalkOpen(talking);
    return () => setBotTalkOpen(false);
  }, [talking]);
  const exchange = talk?.kind === "handoff" ? talk.exchange : null;
  const since = useMemo(() => latestPersonTurn(bot.messages), [bot.messages]);
  const current = useBotExchanges(bot.threadId, since, Boolean(bot.busy || bot.waitingForTeammates));
  const covered = current.exchanges.some((entry) => entry.id === exchange?.id);
  const earlier = useEarlierExchange(bot.threadId, exchange?.id, exchange?.sentAt, covered);
  const exchanges = useMemo(() => earlier && !covered ? { ...current, exchanges: [...current.exchanges, earlier] } : current,
    [current, earlier, covered]);
  const transcript = useMemo(() => talk?.kind === "peer" ? visibleMessages(bot) : [], [talk?.kind, bot]);
  return (
    <BotExchangesContext value={exchanges}>
      <OpenExchangeContext value={openExchange}><OpenPeerTalkContext value={openPeer}>{children}</OpenPeerTalkContext></OpenExchangeContext>
      {talk?.kind === "handoff" && <HandoffExchangeView key={botTalkKey(talk)} exchange={talk.exchange} onClose={close} />}
      {talk?.kind === "peer" && <PeerTalkPane key={botTalkKey(talk)} talk={talk} messages={transcript} onClose={close} />}
    </BotExchangesContext>
  );
}

export function HandoffExchangeView({ exchange: { asker, helper, threadId, id, endedAt }, onClose }: { exchange: HandoffExchange; onClose: () => void }) {
  const [transcript, dispatch] = useReducer(handoffTranscript, LOADING_TRANSCRIPT);
  const [load, setLoad] = useState(0);
  const reload = () => {
    dispatch({ type: "reload" });
    setLoad((count) => count + 1);
  };
  const bots = useStoreSelector((state) => state.bots);

  useEffect(() => {
    let current = true;
    loadFullThread(threadId).then(
      ({ messages, activeLeafId }) => current && dispatch({ type: "loaded", messages, activeLeafId }),
      () => current && dispatch({ type: "failed" }),
    );
    return () => { current = false; };
  }, [threadId, load]);

  useEffect(() => listenLiveFrames({
    onFrame: (frame) => {
      if (!("threadId" in frame) || frame.threadId !== threadId) return;
      if (frame.kind === "message" || frame.kind === "message.patch") {
        dispatch({ type: "message", message: frame.message as Message, patch: frame.kind === "message.patch" });
      } else if (frame.kind === "thread") dispatch({ type: "active", activeLeafId: frame.activeLeafId });
    },
    onMissedFrames: reload,
  }), [threadId]);

  const entry = use(BotExchangesContext).exchanges.find((candidate) => candidate.id === id);
  const lines = useMemo(() => id === undefined ? null
    : exchangeLines(visibleMessages(transcript), { id, state: entry?.state ?? "working", finishedAt: entry?.finishedAt ?? endedAt }),
  [transcript, id, entry?.state, entry?.finishedAt, endedAt]);
  const you = t("chat.you");
  const rows = useMemo(() => {
    const all = conversationRows(transcript, asker, helper, you);
    return !lines ? all : lines.kind === "lines" ? all.filter((row) => lines.ids.has(row.id)) : [];
  }, [transcript, asker.botId, asker.name, asker.color, helper.botId, helper.name, helper.color, you, lines]);
  // The newest line stays in sight as lines come in, unless the person scrolled up to read.
  const listRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && atEnd.current) list.scrollTop = list.scrollHeight;
  }, [rows]);

  const today = localDay(Date.now());
  const label = t("chat.handoffExchange.label", { asker: asker.name, helper: helper.name });
  const backTo = t("chat.handoffExchange.backTo", { name: asker.name });
  const botOf = (speaker: ConversationSpeaker) => speaker.botId ? bots.find((candidate) => candidate.id === speaker.botId) : undefined;

  return (
    <BesideAside data-handoff-exchange={threadId} aria-label={label}>
      <BesidePaneHeader onBack={onClose} backLabel={t("chat.handoffExchange.back")} backData={{ "data-exchange-back": "" }}
        onClose={onClose} closeLabel={t("common.close")} heading={
        <div role="group" aria-label={label} data-chathead-pill className="flex min-w-0 flex-1 items-center gap-1.5 text-ink">
          <button type="button" onClick={onClose} aria-label={backTo} title={backTo}
            className="flex min-w-0 items-center gap-2 rounded-full py-1 ps-1 pe-2 hover:bg-ink/[0.06]">
            <Face speaker={asker} bot={botOf(asker)} />
            <span dir="auto" className="min-w-0 truncate text-[14px] font-medium leading-5">{asker.name}</span>
          </button>
          <ArrowLeftRight size={14} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
          <span className="flex min-w-0 items-center gap-2">
            <Face speaker={helper} bot={botOf(helper)} />
            <span dir="auto" className="min-w-0 truncate text-[14px] font-medium leading-5">{helper.name}</span>
          </span>
        </div>
      } />
      <div
        ref={listRef}
        className="glass-scroller min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4"
        onScroll={(event) => {
          const list = event.currentTarget;
          atEnd.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
        }}
      >
        <div role="log" aria-live="polite" aria-label={label} data-simple-rows=""
          className="glass-scroller-content relative flex w-full flex-col gap-4 pb-8 pt-2">
          {rows.map((row, index) => {
            const previous = rows[index - 1], next = rows[index + 1];
            const day = !previous || localDay(row.at) !== localDay(previous.at);
            const above = Boolean(previous) && !day && sameSpeaker(previous!, row);
            const below = Boolean(next) && localDay(next!.at) === localDay(row.at) && sameSpeaker(next!, row);
            const person = row.side === "person";
            return (
              <Fragment key={row.id}>
                {day && <DaySeparator at={row.at} today={today} simple />}
                <div data-mid={row.id} data-side={row.side} className={cn("flex w-full flex-col", person ? "items-end" : "items-start", above && SIMPLE_STACKED)}>
                  {!above && !person && (
                    <div className="mb-1"><ClusterLabel bot={botOf(row.speaker)} name={row.speaker.name} color={row.speaker.color ?? ""} /></div>
                  )}
                  <div
                    data-chat-bubble="simple" data-look={person ? "user-bubble" : "bot-bubble"}
                    title={new Date(row.at).toLocaleString(intlLocale())}
                    className={cn("chat-text w-fit", SIMPLE_BUBBLE_MAX,
                      person ? cn(SIMPLE_USER_BUBBLE, "whitespace-pre-wrap [overflow-wrap:anywhere] text-ink") : SIMPLE_BOT_BUBBLE,
                      joinedCorners(person ? "end" : "start", { above, below }))}
                  >
                    {person ? row.text : <ChatMarkdown text={row.text} />}
                  </div>
                </div>
              </Fragment>
            );
          })}
          {!rows.length && (
            <p data-exchange-note className="py-6 text-center text-[13px] text-ink-secondary">
              {transcript.loading ? t("chat.handoffExchange.loading")
                : transcript.failed ? t("chat.handoffExchange.failed")
                : lines?.kind === "waiting" ? t("chat.botExchange.waiting", { helper: helper.name })
                : lines?.kind === "unknown" ? t("chat.botExchange.unknown", { helper: helper.name })
                : t("chat.handoffExchange.empty")}
            </p>
          )}
          {transcript.failed && (
            <div className="text-center">
              <button type="button" onClick={reload}
                className="rounded-full bg-control px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-raised-hover">
                {t("common.tryAgain")}
              </button>
            </div>
          )}
        </div>
      </div>
      {id && <div className="shrink-0 border-t border-hairline/40"><BotExchangeStatus id={id} /></div>}
    </BesideAside>
  );
}

function sameSpeaker(a: ConversationRow, b: ConversationRow): boolean {
  return a.side === b.side && a.speaker.botId === b.speaker.botId && a.speaker.name === b.speaker.name;
}

function Face({ speaker, bot }: { speaker: ConversationSpeaker; bot: Bot | undefined }) {
  if (bot) return <BotAvatar bot={bot} state="happy" size={24} animated={false} />;
  return <InitialsAvatar initials={speaker.name.slice(0, 1).toUpperCase()} size={24} />;
}
