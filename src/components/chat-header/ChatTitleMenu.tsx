import { ChevronDown, Code2, List, Pin } from "lucide-react";

import { openCodeStudio, useCodeStudio } from "@/lib/code-studio";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import type { ChatActivity } from "../ChatActivity";
import { ExportMore, useChatMoreItems } from "../ChatMoreMenu";
import type { PinnedPreview } from "../PinnedMessagesMenu";
import { PUBLISH_ITEM } from "../publish-template";
import { CONVERSATION_SHARE_KEYS } from "../share-menu/share-menu";
import { useShareMenu } from "../share-menu/use-share-menu";
import { SidebarPopoverMenu, type SidebarMenuItem } from "../SidebarPopoverMenu";

function activityItem(activity: ChatActivity, botId: string, openLogs: (botId: string) => void): SidebarMenuItem {
  const toggle = (key: string, label: string, on: boolean, onToggle: () => void): SidebarMenuItem => ({
    key, label, keepOpen: true, switchedOn: on, onSelect: onToggle,
  });
  return {
    key: "chat-activity",
    label: t("chat.automation.activity"),
    icon: <List size={16} />,
    onSelect: () => {},
    submenu: [
      toggle("activity-routines", t("chat.automation.showInChat"), activity.routines, activity.toggleRoutines),
      toggle("activity-tools", t("chat.automation.showTools"), activity.tools, activity.toggleTools),
      { key: "activity-logs", label: t("chat.automation.openLogs"), separatorBefore: true, onSelect: () => openLogs(botId) },
    ],
  };
}

export type TitleMenuPins = { pins: readonly PinnedPreview[]; onJump: (messageId: string) => void; onUnpin?: (messageId: string) => void };

function pinnedItem({ pins, onJump, onUnpin }: TitleMenuPins): SidebarMenuItem | null {
  if (!pins.length) return null;
  return {
    key: "pinned",
    label: t("chat.pinnedMessages"),
    icon: <Pin size={16} />,
    onSelect: () => {},
    submenu: pins.flatMap((pin): SidebarMenuItem[] => [
      { key: `pinned-jump:${pin.id}`, label: pin.text, subtitle: pin.sender, title: t("chat.pinnedJump"), onSelect: () => onJump(pin.id) },
      ...(onUnpin ? [{ key: `pinned-unpin:${pin.id}`, label: t("chat.unpinMessage"), separatorBefore: true, onSelect: () => onUnpin(pin.id) }] : []),
    ]),
  };
}

const insideShare = (item: SidebarMenuItem) => item.key === PUBLISH_ITEM || CONVERSATION_SHARE_KEYS.includes(item.key);

/** The header's own rows ahead of the conversation's: Pinned messages, Share, and Advanced mode's Chat activity and Code studio. */
export function titleMenuItems(more: SidebarMenuItem[], own: SidebarMenuItem[]): SidebarMenuItem[] {
  const rest = more.some(insideShare) ? more.filter((item) => !insideShare(item)) : more;
  if (!own.length) return rest;
  return [...own, ...rest.map((item, index) => (index === 0 ? { ...item, separatorBefore: true } : item))];
}

/** The ▾ beside the bot's name: everything about this conversation in one menu. */
export function ChatTitleMenu({ bot, activity, studio, pinned }: { bot: Bot; activity?: ChatActivity; studio: boolean; pinned: TitleMenuPins }) {
  const advanced = useAdvancedMode();
  const dispatch = useStoreDispatch();
  const studioOpen = useCodeStudio() === bot.id;
  const { items: more, on } = useChatMoreItems(bot);
  const share = useShareMenu(bot, { headerMenu: <ExportMore key={bot.threadId} bot={bot} /> });
  const own: SidebarMenuItem[] = [];
  const pinRow = pinnedItem(pinned);
  if (pinRow) own.push(pinRow);
  if (share.door) own.push(share.door);
  if (advanced && activity) own.push(activityItem(activity, bot.id, (botId) => dispatch({ type: "showRoutines", section: "logs", botId })));
  if (advanced && studio) own.push({ key: "code-studio", label: t("studio.toggle"), icon: <Code2 size={16} />, active: studioOpen, onSelect: () => openCodeStudio(studioOpen ? null : bot.id) });
  const items = titleMenuItems(more, own);
  return (
    <>
    <SidebarPopoverMenu
      items={items}
      ariaLabel={t("chat.more")}
      placement="below"
      triggerClassName="shrink-0 rounded-full"
      triggerTitle={t("chat.more")}
      renderTrigger={({ open }) => (
        <span
          data-testid="chat-more"
          data-chathead-title-menu
          className={cn(
            "flex size-7 items-center justify-center rounded-full transition-colors hover:bg-ink/[0.06]",
            open || on || studioOpen ? "text-accent" : "text-ink-secondary hover:text-ink",
          )}
        >
          <ChevronDown size={14} aria-hidden="true" />
        </span>
      )}
    />
    {share.dialog}
    </>
  );
}
