import { FolderOpen, ListTodo, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import type { Action, AppState } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

import { navIconTone } from "./SidebarNavRow";

function PlaceRow({ id, view, action, Icon, label }: { id: string; view: AppState["activeView"]; action: Action; Icon: LucideIcon; label: string }) {
  const active = useStoreSelector((state) => state.activeView === view);
  const dispatch = useStoreDispatch();
  return (
    <button type="button" data-sidebar-nav={id} aria-current={active ? "page" : undefined} onClick={() => dispatch(action)}
      className={cn("flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60", active ? "bg-raised" : "hover:bg-raised/60")}>
      <span className="grid size-8 shrink-0 place-items-center"><Icon size={16} aria-hidden="true" className={navIconTone(active)} /></span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-ink">{label}</span>
    </button>
  );
}

/** The places under Inbox, lined up with it, ahead of the bots: Work, and in Advanced mode Files once My Cloud is Ready. */
export function SidebarPlaces({ withFiles }: { withFiles: boolean }) {
  const files = useCloudFilesReady() && withFiles;
  return (
    <div data-sidebar-places="" className="flex flex-col gap-0.5 px-1 pb-2">
      <PlaceRow id="work" view="work" action={{ type: "showWork" }} Icon={ListTodo} label={t("work.title")} />
      {files && <PlaceRow id="files" view="files" action={{ type: "showFiles" }} Icon={FolderOpen} label={t("sidebar.nav.files")} />}
    </div>
  );
}
