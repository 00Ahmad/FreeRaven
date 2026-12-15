import type { ReactNode } from "react";
import { ArrowUpRight, Share, UserPlus, Users } from "lucide-react";

import { openExternalLink } from "@/lib/app-links";
import { t } from "@/lib/i18n";
import { currentTaskBot, type Bot } from "@/state/store";
import { useShareDialog } from "../bot-access/ShareBotButton";
import { openConversationDialog, shareChoices, type ConversationTarget } from "../conversation-share/conversation-share";
import { useTeamInviteLink } from "../InvitePeople";
import { PUBLISH_ITEM, usePublishChoices } from "../publish-template";
import type { SidebarMenuItem } from "../SidebarPopoverMenu";
import { BOT_SHARE_KEY, CONVERSATION_SHARE_KEYS, INVITE_KEY, SHARE_MENU_KEY, shareDoor, shareMenuRows } from "./share-menu";

export function conversationShareRows(sharing: { team: boolean; person: boolean }, target: ConversationTarget): SidebarMenuItem[] {
  const [team, person] = CONVERSATION_SHARE_KEYS;
  return [
    ...(sharing.team ? [{ key: team!, label: t("conversationShare.withTeam"), icon: <Users size={16} />, onSelect: () => openConversationDialog({ kind: "team", ...target }) }] : []),
    ...(sharing.person ? [{ key: person!, label: t("conversationShare.withPerson"), icon: <UserPlus size={16} />, onSelect: () => openConversationDialog({ kind: "person", ...target }) }] : []),
  ];
}

export function useShareMenu(profile: Bot, { conversation = true, headerMenu }: { conversation?: boolean; headerMenu?: ReactNode } = {}): {
  rows: SidebarMenuItem[]; door: SidebarMenuItem | null; dialog: ReactNode;
} {
  const share = useShareDialog(profile, headerMenu);
  const publishChoices = usePublishChoices();
  const invite = useTeamInviteLink();
  const onTeam = Boolean(share.teamName);
  const threadId = currentTaskBot(profile).threadId;
  const openTask = profile.tasks?.find((task) => task.threadId === threadId);
  const sharing = conversation ? shareChoices(profile, openTask, onTeam) : { team: false, person: false };
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const rows = shareMenuRows({
    conversation: conversationShareRows(sharing, { botId: profile.id, threadId }),
    bot: onTeam && !profile.defaultBot?.person ? { key: BOT_SHARE_KEY, label: t("botAccess.title", { bot: profile.name }), icon: <Share size={16} />, onSelect: share.open } : null,
    publish: publishChoices(profile).map((choice) => ({ key: `${PUBLISH_ITEM}:${choice.key}`, label: choice.label, icon: choice.icon, onSelect: choice.onSelect })),
    invite: invite && !remoteClient ? { key: INVITE_KEY, label: t("sidebar.invitePeople"), icon: <UserPlus size={16} />,
      trailing: <ArrowUpRight size={12} aria-hidden="true" className="text-ink-tertiary" />, onSelect: () => void openExternalLink(invite) } : null,
  }, t("template.publish"));
  const door = shareDoor(rows, { key: SHARE_MENU_KEY, label: t("botAccess.share"), icon: <Share size={16} /> });
  return { rows, door, dialog: share.dialog };
}
