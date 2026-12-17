import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, Check, Loader2, Search, X, type LucideIcon } from "lucide-react";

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
  /** Installs from the list row in one tap, when nothing more has to be asked first. Without it the row's Install opens the detail. */
  quickInstall?: () => Promise<void>;
}

/** A library laid out like VS Code's Extensions view: a search box over an Installed list and a Browse list, with the picked
 * entry's detail beside it. The caller says what Install, Uninstall and the detail body are. */
export function ExtensionsView({ title, subtitle, searchLabel, items, loading, error, toolbar, detail, emptyIcon: EmptyIcon }: {
  title: string;
  subtitle?: string;
  searchLabel: string;
  items: readonly ExtensionItem[];
  loading?: boolean;
  error?: string | null;
  toolbar?: ReactNode;
  detail: (item: ExtensionItem) => ReactNode;
  emptyIcon?: LucideIcon;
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

  const [installing, setInstalling] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const quick = async (item: ExtensionItem) => {
    if (!item.quickInstall) return setPickedId(item.id);
    setInstalling(item.id); setRowError(null);
    try { await item.quickInstall(); } catch (cause) { setRowError(cause instanceof Error ? cause.message : String(cause)); }
    setInstalling(null);
  };

  const row = (item: ExtensionItem) => {
    const current = item.id === pickedId;
    return (
      <li key={item.id} className={cn("group/row relative flex items-center gap-1 rounded-xl transition-colors duration-150 motion-reduce:transition-none", current ? "bg-accent/[0.12]" : "hover:bg-ink/[0.05]")}>
        <button type="button" data-extension={item.id} aria-current={current ? "true" : undefined} onClick={() => setPickedId(item.id)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2.5 text-left outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
          <Monogram name={item.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-medium leading-5 text-ink">{item.name}</span>
            <span className="line-clamp-2 text-[12px] leading-4 text-ink-secondary">{item.installed && item.note ? item.note : item.description}</span>
          </span>
        </button>
        <span className="shrink-0 pe-2.5">
          {item.installed ? (
            <span className="inline-flex h-7 items-center gap-1 rounded-full bg-success/[0.14] px-2.5 text-[12px] font-medium text-success"><Check size={12} strokeWidth={2.25} aria-hidden="true" />{t("extensions.installed")}</span>
          ) : (
            <button type="button" data-extension-quick={item.id} disabled={installing !== null} onClick={() => void quick(item)} aria-label={`${t("extensions.install")} ${item.name}`}
              className="inline-flex h-7 min-w-[64px] items-center justify-center gap-1 rounded-full bg-accent/[0.14] px-3 text-[12px] font-semibold text-accent-text outline-none transition-colors duration-150 hover:bg-accent/[0.22] focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50 motion-reduce:transition-none">
              {installing === item.id ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : t("extensions.install")}
            </button>
          )}
        </span>
      </li>
    );
  };
  const section = (label: string, list: ExtensionItem[], testId: string) => list.length > 0 && (
    <section aria-label={label} data-extensions-section={testId}>
      <h3 className="sticky top-0 z-10 bg-app/90 px-3 pb-1 pt-4 text-[11px] font-semibold uppercase leading-4 tracking-[0.04em] text-ink-tertiary backdrop-blur">{label} <span className="tabular-nums">{list.length}</span></h3>
      <ul className="flex flex-col gap-0.5">{list.map(row)}</ul>
    </section>
  );
  const Empty = EmptyIcon ?? Search;

  return (
    <div data-extensions-view className="flex h-full min-h-0 min-w-0 flex-1 bg-app">
      <div className={cn("flex min-h-0 w-full flex-col border-r-[0.5px] border-edge md:w-[400px] md:shrink-0", picked && "max-md:hidden")}>
        <div className="shrink-0 px-5 pb-3 pt-5">
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 flex-1 truncate text-[22px] font-semibold leading-7 tracking-[-0.02em] text-ink">{title}</h1>
            {toolbar}
          </div>
          {subtitle && <p className="mt-1 text-[13px] leading-[18px] text-ink-secondary">{subtitle}</p>}
          <label className="relative mt-4 block">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
            <input type="text" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={searchLabel} placeholder={searchLabel}
              onKeyDown={(event) => { if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); setQuery(""); } }}
              className="h-9 w-full rounded-xl bg-inset pl-9 pr-9 text-[14px] text-ink outline-none placeholder:text-ink-tertiary transition-shadow duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none" />
            {query && (
              <button type="button" data-search-clear="" aria-label={t("extensions.clearSearch")} onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-ink/10 text-ink-secondary outline-none hover:bg-ink/20 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"><X size={12} strokeWidth={2.25} aria-hidden="true" /></button>
            )}
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 [scrollbar-width:thin]">
          {(error || rowError) && <p role="alert" className="mx-2 mt-1 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger">{error ?? rowError}</p>}
          {loading && items.length === 0 ? (
            <p className="flex items-center gap-2 px-3 py-6 text-[13px] text-ink-secondary" role="status"><Loader2 size={14} className="animate-spin" aria-hidden="true" />{t("extensions.loading")}</p>
          ) : shown.length === 0 ? (
            <p className="px-3 py-8 text-center text-[13px] text-ink-secondary" role="status">{t("extensions.none")}</p>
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
          <div className="mx-auto max-w-[680px] px-8 py-8">
            <button type="button" onClick={() => setPickedId(null)} className="mb-3 inline-flex items-center gap-1 rounded-full text-[13px] text-ink-secondary hover:text-ink md:hidden">
              <ChevronLeft size={14} aria-hidden="true" className="rtl:-scale-x-100" />{t("extensions.back")}
            </button>
            {detail(picked)}
          </div>
        ) : (
          <div data-extensions-empty="" className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
            <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-2xl bg-inset text-ink-tertiary"><Empty size={26} strokeWidth={1.5} /></span>
            <p className="max-w-[260px] text-[14px] leading-5 text-ink-secondary">{t("extensions.pick")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** A tinted initial: the hue comes from the name, so each entry keeps one colour, and mixes toward the text colour to read on any theme. */
export function Monogram({ name, size = 40 }: { name: string; size?: number }) {
  let hue = 0;
  for (const char of name) hue = (hue * 31 + char.charCodeAt(0)) % 360;
  return (
    <span aria-hidden="true" style={{
      width: size, height: size, fontSize: Math.round(size * 0.42),
      background: `hsl(${hue} 65% 52% / 0.16)`, color: `color-mix(in srgb, hsl(${hue} 70% 52%) 72%, var(--color-ink))`,
    }} className="flex shrink-0 items-center justify-center rounded-xl font-semibold leading-none">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** The head of a detail view: mark, name, what group it is in, then its actions. */
export function ExtensionHead({ item, actions }: { item: ExtensionItem; actions: ReactNode }) {
  return (
    <header className="flex items-start gap-5">
      <Monogram name={item.name} size={64} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[24px] font-semibold leading-8 tracking-[-0.02em] text-ink">{item.name}</h2>
        <p className="mt-0.5 flex items-center gap-2 text-[13px] leading-[18px] text-ink-secondary">{item.group}{item.installed && <span className="inline-flex items-center gap-1 rounded-full bg-success/[0.14] px-2 py-px text-[11px] font-medium text-success"><Check size={11} strokeWidth={2.25} aria-hidden="true" />{t("extensions.installed")}</span>}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>
      </div>
    </header>
  );
}

export const PRIMARY_BUTTON = "ui-button ui-button-primary min-h-9 min-w-[120px] justify-center px-4 text-[14px] font-semibold";
export const QUIET_BUTTON = "ui-button min-h-9 px-4 text-[14px]";
