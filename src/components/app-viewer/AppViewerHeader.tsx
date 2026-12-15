import type { ReactNode, Ref } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { TOOL_PAGE_TITLE, ToolPageActions, ToolPageHeader } from "../ToolPageShell";
import { BesidePaneHeader } from "../beside-pane/BesidePaneHeader";
import { VIEWER_CLOSE_LABEL, ViewerActions, type AppViewerActions, type AppViewerSize } from "./ViewerActions";

export type { AppViewerActions, AppViewerSize, ViewerPin } from "./ViewerActions";

type BesideHeaderProps = {
  size: "beside";
  title: string;
  subtitle?: string;
  actions: AppViewerActions;
};

type PageHeaderProps = {
  size: Exclude<AppViewerSize, "beside">;
  title: string;
  titleHint?: string;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  actions: AppViewerActions;
  onBack?: () => void;
  backLabel?: string;
  backRef?: Ref<HTMLButtonElement>;
};

/** One app viewer at its three sizes: beside the chat it is the pane header every beside pane shares, with Close last;
 * in place and in its own window, a page header. */
export function AppViewerHeader(props: BesideHeaderProps | PageHeaderProps) {
  if (props.size === "beside") {
    const { size, title, subtitle, actions } = props;
    return (
      <BesidePaneHeader title={title} subtitle={subtitle}
        actions={<ViewerActions size={size} actions={actions} close={false} />}
        onClose={actions.close} closeLabel={t(VIEWER_CLOSE_LABEL)} />
    );
  }
  const { size, title, titleHint, subtitle, leading, trailing, actions, onBack, backLabel, backRef } = props;
  const heading = (
    <div className="flex min-w-0 flex-1 basis-0 items-center gap-2.5">
      {leading}
      <h1 dir="auto" className={cn(TOOL_PAGE_TITLE, "min-w-0 truncate")} title={titleHint ?? title}>{title}</h1>
      {subtitle}
      {trailing}
    </div>
  );
  if (onBack && backLabel) {
    return (
      <ToolPageHeader backLabel={backLabel} onBack={onBack} backRef={backRef}>
        {heading}
        <ToolPageActions><ViewerActions size={size} actions={actions} /></ToolPageActions>
      </ToolPageHeader>
    );
  }
  return (
    <header className="shrink-0 border-b border-hairline/35 bg-app px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {heading}
        <ViewerActions size={size} actions={actions} />
      </div>
    </header>
  );
}
