import type { SidebarMenuItem } from "../SidebarPopoverMenu";

export const SHARE_MENU_KEY = "share";
export const BOT_SHARE_KEY = "share-bot";
export const INVITE_KEY = "share-invite";
export const CONVERSATION_SHARE_KEYS: readonly string[] = ["share-team", "share-person"];

export interface ShareRows {
  conversation: readonly SidebarMenuItem[];
  bot: SidebarMenuItem | null;
  publish: readonly SidebarMenuItem[];
  invite: SidebarMenuItem | null;
}

export function shareMenuRows({ conversation, bot, publish, invite }: ShareRows, publishHeading?: string): SidebarMenuItem[] {
  const kinds: SidebarMenuItem[][] = [
    [...conversation],
    bot ? [bot] : [],
    publish.map((row, index) => (index === 0 && publishHeading ? { ...row, heading: publishHeading } : row)),
    invite ? [invite] : [],
  ].filter((kind) => kind.length > 0);
  return kinds.flatMap((kind, index) => kind.map((row, at) => ({ ...row, separatorBefore: index > 0 && at === 0 })));
}

export function shareDoor(rows: readonly SidebarMenuItem[], door: Omit<SidebarMenuItem, "onSelect" | "submenu">): SidebarMenuItem | null {
  if (!rows.length) return null;
  if (rows.length === 1 && rows[0]!.key === BOT_SHARE_KEY) return { ...door, onSelect: rows[0]!.onSelect };
  return { ...door, onSelect: () => {}, submenu: [...rows] };
}

/** The bot menu's door to its sharing: off a team, where Publish is the only kind of sharing, it is Publish. */
export const botShareDoor = (onTeam: boolean): "share" | "publish" => (onTeam ? "share" : "publish");
