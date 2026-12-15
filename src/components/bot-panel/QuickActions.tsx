import type { ReactNode } from "react";
import { MessageCircle, Monitor, Phone, Share } from "lucide-react";

import { t } from "@/lib/i18n";
import { effectiveCallMode, useCallMode } from "@/lib/call-mode";
import { answersCallStart, requestCallStart } from "@/lib/call-start-request";
import { focusComposer } from "@/lib/focus-composer";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { useDesktopCapabilities } from "../DesktopCapabilities";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";
import { useShareMenu } from "../share-menu/use-share-menu";
import { useOpenComputer } from "./ComputerTab";

const QUICK_ACTION = "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl bg-ink/[0.05] px-1 pb-1.5 pt-2 text-accent-text hover:bg-ink/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-border";

function QuickActionFace({ icon, label }: { icon: ReactNode; label: string }) {
  return <>
    {icon}
    <span className="max-w-full truncate text-[11px] font-medium leading-4">{label}</span>
  </>;
}

function QuickAction({ id, icon, label, onClick }: { id: string; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" data-panel-quick={id} onClick={onClick} className={QUICK_ACTION}>
      <QuickActionFace icon={icon} label={label} />
    </button>
  );
}

function ShareQuickAction({ bot }: { bot: Bot }) {
  const conversation = useStoreSelector((state) => state.selectedId === bot.id);
  const share = useShareMenu(bot, { conversation });
  const icon = <Share size={18} aria-hidden="true" />;
  if (!share.door) return null;
  return <>
    {share.door.submenu ? (
      <div data-panel-quick="share" className="flex min-w-0 flex-1 [&>div]:flex [&>div]:w-full">
        <SidebarPopoverMenu key={bot.threadId} items={share.door.submenu} ariaLabel={t("botAccess.share")} placement="above" align="end" triggerClassName={QUICK_ACTION}
          renderTrigger={() => <QuickActionFace icon={icon} label={t("botAccess.share")} />} />
      </div>
    ) : <QuickAction id="share" icon={icon} label={t("botAccess.share")} onClick={share.door.onSelect} />}
    {share.dialog}
  </>;
}

/** The card's row of shortcuts to what the chat already offers: write, call, watch the screen, share. */
export function QuickActions({ bot, onClose }: { bot: Bot; onClose: () => void }) {
  const openComputer = useOpenComputer(bot);
  const { capabilities, ready } = useDesktopCapabilities();
  const callMode = effectiveCallMode(useCallMode(), { turnsCanRun: !ready || capabilities.dictation.available, canLive: true });
  const message = () => { onClose(); focusComposer(); };
  return (
    <div data-panel-quick-actions="" className="mt-4 flex gap-2">
      <QuickAction id="message" icon={<MessageCircle size={18} aria-hidden="true" />} label={t("inbox.subject.message")} onClick={message} />
      {answersCallStart(bot.id) && <QuickAction id="call" icon={<Phone size={18} aria-hidden="true" />} label={t("routines.kind.call")} onClick={() => requestCallStart(bot.id, callMode)} />}
      <QuickAction id="screen" icon={<Monitor size={18} aria-hidden="true" />} label={t("computer.tab.computer")} onClick={() => openComputer()} />
      <ShareQuickAction bot={bot} />
    </div>
  );
}
