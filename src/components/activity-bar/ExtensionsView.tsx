import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, Check, Loader2, Search } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

export interface ExtensionItem {
  id: string;
  name: string;
  description: string;
  group: string;
  installed: boolean;
  /** Small text under the name when installed (a version, "On this computer"). */
  note?: string;
}

/** A library laid out like VS Code's Extensions view: a search box over an Installed list and a Browse list, with the picked
 * entry's detail beside it. The caller says what Install, Uninstall and the detail body are. */
export function ExtensionsView({ title, subtitle, searchLabel, items, loading, error, toolbar, detail }: {
  title: string;
  subtitle?: string;
  searchLabel: string;
  items: readonly ExtensionItem[];
  loading?: boolean;
  error?: string | null;
  toolbar?: ReactNode;
  detail: (item: ExtensionItem) => ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = items.find((each) => each.id === pickedId) ?? null;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = useMemo(() => items.filter((each) => {
    const hay = `${each.name} ${each.description} ${each.id} ${each.group}`.toLowerCase();
    return words.every((word) => hay.includes(word));
  }), [items, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const installed = shown.filter((each) => each.installed);
  const browse = shown.filter((each) => !each.installed);

  const row = (item: ExtensionItem) => (
    <li key={item.id}>
      <button type="button" data-extension={item.id} aria-current={item.id === pickedId ? "true" : undefined} onClick={() => setPickedId(item.id)}
        className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none hover:bg-ink/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus",
          item.id === pickedId && "bg-raised")}>
        <Monogram name={item.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium leading-[18px] text-ink">{item.name}</span>
          <span className="block truncate text-[12px] leading-4 text-ink-tertiary">{item.installed && item.note ? item.note : item.description}</span>
        </span>
        {item.installed && <Check size={14} aria-label={t("extensions.installed")} className="shrink-0 text-success" />}
      </button>
    </li>
  );
  const section = (label: string, list: ExtensionItem[], testId: string) => list.length > 0 && (
    <section aria-label={label} data-extensions-section={testId}>
      <h3 className="px-2 pb-1 pt-3 text-[12px] font-medium leading-4 text-ink-tertiary">{label} <span className="tabular-nums">{list.length}</span></h3>
      <ul>{list.map(row)}</ul>
    </section>
  );

  return (
    <div data-extensions-view className="flex h-full min-h-0 min-w-0 flex-1 bg-app">
      <div className={cn("flex min-h-0 w-full flex-col border-r-[0.5px] border-edge md:w-[340px] md:shrink-0", picked && "max-md:hidden")}>
        <div className="shrink-0 px-4 pb-2 pt-4">
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold leading-6 tracking-[-0.01em] text-ink">{title}</h1>
            {toolbar}
          </div>
          {subtitle && <p className="mt-0.5 text-[12px] leading-4 text-ink-tertiary">{subtitle}</p>}
          <label className="relative mt-3 block">
            <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={searchLabel} placeholder={searchLabel}
              className="h-8 w-full rounded-full bg-inset pl-8 pr-3 text-[13px] text-ink outline-none placeholder:text-ink-tertiary focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 [scrollbar-width:thin]">
          {error && <p role="alert" className="mx-2 mt-2 rounded-lg bg-danger/10 px-3 py-2 text-[12px] text-danger">{error}</p>}
          {loading && items.length === 0 ? (
            <p className="flex items-center gap-2 px-2 py-6 text-[13px] text-ink-secondary" role="status"><Loader2 size={14} className="animate-spin" aria-hidden="true" />{t("extensions.loading")}</p>
          ) : shown.length === 0 ? (
            <p className="px-2 py-6 text-[13px] text-ink-secondary" role="status">{t("extensions.none")}</p>
          ) : (
            <>
              {section(t("extensions.installed"), installed, "installed")}
              {section(t("extensions.browse"), browse, "browse")}
            </>
          )}
        </div>
      </div>
      <div data-extension-detail={picked?.id} className={cn("min-h-0 min-w-0 flex-1 overflow-y-auto", !picked && "max-md:hidden")}>
        {picked ? (
          <div className="mx-auto max-w-[640px] px-6 py-6">
            <button type="button" onClick={() => setPickedId(null)} className="mb-3 inline-flex items-center gap-1 rounded-full text-[13px] text-ink-secondary hover:text-ink md:hidden">
              <ChevronLeft size={14} aria-hidden="true" className="rtl:-scale-x-100" />{t("extensions.back")}
            </button>
            {detail(picked)}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-[13px] text-ink-tertiary">{t("extensions.pick")}</div>
        )}
      </div>
    </div>
  );
}

export function Monogram({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-lg bg-inset text-[14px] font-semibold text-ink-secondary ring-1 ring-ink/[0.06]">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** The head of a detail view: mark, name, what group it is in, then its actions. */
export function ExtensionHead({ item, actions }: { item: ExtensionItem; actions: ReactNode }) {
  return (
    <header className="flex items-start gap-4">
      <Monogram name={item.name} size={56} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{item.name}</h2>
        <p className="text-[12px] leading-4 text-ink-tertiary">{item.group}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>
      </div>
    </header>
  );
}

export const PRIMARY_BUTTON = "ui-button ui-button-primary";
export const QUIET_BUTTON = "ui-button";
