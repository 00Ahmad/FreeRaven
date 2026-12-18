import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { WIZ_SUB, WIZ_TITLE } from "./wizard-ui";

export interface PickItem { id: string; name: string; description: string; category: string }

const hue = (text: string): number => { let sum = 0; for (const char of text) sum = (sum * 31 + char.charCodeAt(0)) % 360; return sum; };

/** A search box, category chips and a grid of tiles with a toggle each: the look of the Connections and Tools steps. */
export function PickGrid({ title, body, items, categories, picked, onToggle, search, empty, note, loading = false }: {
  title: string; body: string; items: readonly PickItem[]; categories: ReadonlyArray<{ id: string; label: string }>;
  picked: readonly string[]; onToggle: (id: string) => void; search: string; empty: string;
  /** A line under a tile's text (for example "Already installed"). */
  note?: (item: PickItem) => string | null; loading?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const present = useMemo(() => categories.filter((entry) => items.some((item) => item.category === entry.id)), [categories, items]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => (!category || item.category === category) && words.every((word) => `${item.name} ${item.description} ${item.id}`.toLowerCase().includes(word)));
  }, [items, query, category]);
  return (
    <>
      <h1 className={WIZ_TITLE}>{title}</h1>
      <p className={WIZ_SUB}>{body}</p>
      <label className="mt-8 flex h-12 w-full items-center gap-3 rounded-full border border-hairline bg-control px-5 transition-shadow focus-within:shadow-[0_0_0_3px_var(--color-accent)] motion-reduce:transition-none">
        <Search size={18} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} data-keep-enter="" spellCheck={false} autoComplete="off"
          aria-label={search} placeholder={search} className="w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-tertiary" />
      </label>
      <div className="mt-4 flex w-full gap-2 overflow-x-auto pb-1" role="group" aria-label={t("setupWizard.pick.categories")}>
        {[{ id: "", label: t("setupWizard.pick.all") }, ...present].map((entry) => {
          const on = (category ?? "") === entry.id;
          return (
            <button key={entry.id || "all"} type="button" aria-pressed={on} data-pick-category={entry.id || "all"} onClick={() => setCategory(entry.id || null)}
              className={cn("wiz-focus shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors motion-reduce:transition-none", on ? "bg-ink text-app" : "bg-ink/[0.06] text-ink-secondary hover:bg-ink/[0.1] hover:text-ink")}>
              {entry.label}
            </button>
          );
        })}
      </div>
      {loading ? <p className="mt-8 text-[14px] text-ink-tertiary wiz-pulse">{t("setupWizard.pick.loading")}</p> : shown.length === 0 ? (
        <p className="mt-8 text-[15px] text-ink-secondary">{empty}</p>
      ) : (
        <ul className="mt-4 grid max-h-[min(42vh,380px)] w-full grid-cols-2 gap-2.5 overflow-y-auto px-0.5 py-1 pr-1.5 sm:grid-cols-3 [mask-image:linear-gradient(to_bottom,transparent,#000_10px,#000_calc(100%-28px),transparent)]">
          {shown.map((item) => {
            const on = picked.includes(item.id);
            const extra = note?.(item) ?? null;
            return (
              <li key={item.id}>
                <button type="button" data-pick={item.id} aria-pressed={on} onClick={() => onToggle(item.id)}
                  className={cn("wiz-lift wiz-focus relative flex h-full min-h-[116px] w-full flex-col items-start gap-1 rounded-[18px] border px-3.5 py-3 text-left", on ? "border-accent bg-accent/[0.08]" : "border-hairline bg-control")}>
                  <span aria-hidden="true" className="mb-1 flex size-8 items-center justify-center rounded-[10px] text-[14px] font-semibold text-white" style={{ background: `hsl(${hue(item.id)} 55% 50%)` }}>{item.name.slice(0, 1).toUpperCase()}</span>
                  <span className="pr-6 text-[14px] font-semibold leading-[18px] text-ink">{item.name}</span>
                  <span className="line-clamp-2 text-[12px] leading-[16px] text-ink-secondary">{item.description}</span>
                  {extra && <span className="text-[11px] text-success">{extra}</span>}
                  <span className={cn("absolute right-3 top-3 flex size-5 items-center justify-center rounded-full border transition-colors motion-reduce:transition-none", on ? "border-accent bg-accent text-accent-ink" : "border-ink/20")}>
                    {on && <Check size={12} strokeWidth={3.5} className="wiz-pop" aria-hidden="true" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
