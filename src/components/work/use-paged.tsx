import { useState } from "react";

import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

export const PAGE_ROWS = 50;

export function usePaged<T>(items: readonly T[], size = PAGE_ROWS, moreKey: LocaleKey = "office.more"): { shown: readonly T[]; more: React.ReactNode } {
  const [pages, setPages] = useState(1);
  const shown = items.slice(0, pages * size);
  const left = items.length - shown.length;
  return {
    shown,
    more: left > 0 && (
      <button type="button" data-show-more onClick={() => setPages((count) => count + 1)} className="ui-button ui-button-ghost ui-button-sm mt-1 self-start">
        {t(moreKey, { count: left })}
      </button>
    ),
  };
}
