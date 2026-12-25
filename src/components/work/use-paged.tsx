import { useState } from "react";

import { t } from "@/lib/i18n";

export const PAGE_ROWS = 50;

export function usePaged<T>(items: readonly T[]): { shown: readonly T[]; more: React.ReactNode } {
  const [pages, setPages] = useState(1);
  const shown = items.slice(0, pages * PAGE_ROWS);
  const left = items.length - shown.length;
  return {
    shown,
    more: left > 0 && (
      <button type="button" data-show-more onClick={() => setPages((count) => count + 1)} className="ui-button ui-button-ghost ui-button-sm mt-1 self-start">
        {t("office.more", { count: left })}
      </button>
    ),
  };
}
