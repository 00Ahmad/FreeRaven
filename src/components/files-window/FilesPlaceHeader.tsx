import type { ReactNode, Ref } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";
import { TOOL_PAGE_TITLE, ToolPageActions, ToolPageHeader } from "../ToolPageShell";

export type PlaceHeader = (title: string, actions?: ReactNode) => ReactNode;

export function FilesPlaceHeader({ title, actions, backRef }: { title: string; actions?: ReactNode; backRef?: Ref<HTMLButtonElement> }) {
  const dispatch = useStoreDispatch();
  return (
    <ToolPageHeader backLabel={t("automations.back")} onBack={() => dispatch({ type: "showChat" })} backRef={backRef}>
      <h1 dir="auto" className={cn(TOOL_PAGE_TITLE, "min-w-0 truncate")} title={title}>{title}</h1>
      {actions && <ToolPageActions>{actions}</ToolPageActions>}
    </ToolPageHeader>
  );
}
