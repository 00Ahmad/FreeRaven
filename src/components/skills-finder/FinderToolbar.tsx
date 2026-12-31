import { ArrowLeft, ChevronDown, Plus, Search } from "lucide-react";
import type { MouseEvent, RefObject } from "react";

import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { Select } from "../Select";
import type { FinderBreadcrumb } from "./finder-model";
import { FinderMoreMenu } from "./FinderMoreMenu";

export function FinderToolbar({
  breadcrumbs,
  departments,
  bots,
  sources,
  narrowLocationValue,
  query,
  searchRef,
  inspectorOpen,
  loading,
  onBackToChat,
  onNarrowLocationChange,
  onQueryChange,
  onToggleInspector,
  onRefresh,
  onNewSkill,
  onOpenAddMenu,
}: {
  breadcrumbs: readonly FinderBreadcrumb[];
  departments: readonly string[];
  bots: readonly Bot[];
  sources: readonly { value: string; label: string }[];
  narrowLocationValue: string;
  query: string;
  searchRef: RefObject<HTMLInputElement | null>;
  inspectorOpen: boolean;
  loading: boolean;
  onBackToChat: () => void;
  onNarrowLocationChange: (val: string) => void;
  onQueryChange: (val: string) => void;
  onToggleInspector: () => void;
  onRefresh: () => void;
  onNewSkill: () => void;
  onOpenAddMenu: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const currentTitle = breadcrumbs[breadcrumbs.length - 1]?.label ?? t("skillsFinder.title");

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-edge bg-panel/80 px-3">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onBackToChat}
          aria-label={t("automations.back")}
          title={t("automations.back")}
          className="flex size-7 shrink-0 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
        >
          <ArrowLeft size={15} aria-hidden="true" />
        </button>

        <h1 className="truncate ps-1 text-[15px] font-semibold tracking-[-0.015em] text-ink">
          {currentTitle}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div>
          <Select
            size="sm"
            aria-label={t("skillsFinder.sidebarAria")}
            value={narrowLocationValue}
            onChange={(e) => onNarrowLocationChange(e.target.value)}
          >
            <option value="root">{t("skillsFinder.allFolders")}</option>
            <option value="library">{t("skillsFinder.group.workspace")}</option>
            <option value="learned">{t("skillsFinder.learned")}</option>
            <optgroup label={t("skillsFinder.group.bots")}>
              {departments.map((d) => <option key={d} value={`dept:${d}`}>{d}</option>)}
              {bots.map((b) => <option key={b.id} value={`bot:${b.id}`}>{b.name}</option>)}
            </optgroup>
            {sources.length > 0 && (
              <optgroup label={t("skillsFinder.group.locations")}>
                {sources.map((src) => <option key={src.value} value={src.value}>{src.label}</option>)}
              </optgroup>
            )}
          </Select>
        </div>

        <label className="flex h-7 w-40 items-center gap-1.5 rounded-[6px] border border-hairline/70 bg-inset px-2 focus-within:border-focus max-sm:w-28">
          <Search size={13} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
          <input
            ref={searchRef}
            dir="auto"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t("skillsFinder.searchPlaceholder")}
            aria-label={t("skillsFinder.searchPlaceholder")}
            className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-ink-tertiary"
          />
        </label>

        <FinderMoreMenu inspectorOpen={inspectorOpen} loading={loading} onToggleInspector={onToggleInspector} onRefresh={onRefresh} />

        <button
          type="button"
          data-finder-add
          aria-haspopup="menu"
          onClick={onOpenAddMenu}
          title={t("skillsFinder.addMenu")}
          className="ui-button ui-button-md ui-button-pill"
        >
          {t("skillsFinder.add")}
          <ChevronDown size={14} aria-hidden="true" />
        </button>

        <button type="button" data-finder-new onClick={onNewSkill} className="ui-button ui-button-md ui-button-pill ui-button-primary">
          <Plus size={14} aria-hidden="true" />
          {t("skillsFinder.newSkill")}
        </button>
      </div>
    </header>
  );
}
