import { Check, CircleStop } from "lucide-react";

import { t } from "@/lib/i18n";
import type { FinishedMapNode } from "@/lib/office/project-map-layout";
import { chooseOffice } from "@/lib/office/view-choice";
import { finishedLine, listOf } from "./map-words";
import { NodeButton } from "./NodeButton";

export function FinishedNode({ node }: { node: FinishedMapNode }) {
  const unfold = (card: HTMLElement) => {
    card.closest<HTMLElement>("[data-project-map]")?.focus({ preventScroll: true });
    chooseOffice({ showFinished: true });
  };
  return (
    <NodeButton node={node} description={listOf(node.rows)} onClick={(event) => unfold(event.currentTarget)}>
      <span className="flex h-full items-center gap-2 text-[13px] leading-[18px]">
        {node.done > 0
          ? <Check size={16} aria-hidden="true" className="shrink-0 text-success" />
          : <CircleStop size={16} aria-hidden="true" className="shrink-0 text-ink-tertiary" />}
        <span className="min-w-0 flex-1 truncate font-medium text-ink">{finishedLine(node)}</span>
        <span className="shrink-0 text-[12px] leading-4 text-ink-secondary">{t("office.show")}</span>
      </span>
    </NodeButton>
  );
}
