import type { ReactNode } from "react";
import { Search, type LucideIcon } from "lucide-react";

import { t } from "@/lib/i18n";
import type { BotSettingsSection } from "@/state/store";
import { NavRow, SettingsGroup } from "./rows";

export interface AdvancedSectionEntry {
  id: BotSettingsSection;
  label: string;
  icon: LucideIcon;
}

/** What Advanced mode adds to the card: its own sections, its search, and which section is open. */
export interface AdvancedSections {
  entries: AdvancedSectionEntry[];
  /** the sections the search keeps */
  matched: ReadonlySet<BotSettingsSection>;
  query: string;
  onQuery: (query: string) => void;
  /** what the search says when it keeps none */
  emptyText: string | null;
  open: BotSettingsSection | null;
  onOpen: (id: BotSettingsSection) => void;
  onBack: () => void;
  render: (id: BotSettingsSection) => ReactNode;
}

export function AdvancedSearch({ query, onQuery, onClose }: { query: string; onQuery: (query: string) => void; onClose: () => void }) {
  return (
    <div className="mt-4 flex items-center gap-2 rounded-lg border border-transparent bg-control/70 px-2.5 py-2 focus-within:border-focus">
      <Search size={14} aria-hidden="true" className="shrink-0 text-ink-secondary" />
      <input
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          event.preventDefault();
          if (query) onQuery("");
          else onClose();
        }}
        placeholder={t("botSettings.search")}
        aria-label={t("botSettings.searchAria")}
        className="w-full bg-transparent text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none"
      />
    </div>
  );
}

export function AdvancedSectionRows({ sections }: { sections: AdvancedSections }) {
  const shown = sections.entries.filter((entry) => sections.matched.has(entry.id));
  if (shown.length === 0) {
    return sections.emptyText ? <p className="px-1 text-[13px] leading-relaxed text-ink-secondary">{sections.emptyText}</p> : null;
  }
  return (
    <SettingsGroup label={t("chat.advancedOnly")} anchor="advanced-sections">
      {shown.map((entry) => (
        <NavRow key={entry.id} data-bot-settings-section={entry.id} icon={entry.icon} title={entry.label} onClick={() => sections.onOpen(entry.id)} />
      ))}
    </SettingsGroup>
  );
}
