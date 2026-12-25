import { useId, type ReactNode } from "react";

export function PanelSection({ name, title, value, children }: { name: string; title: string; value?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section data-panel-section={name} aria-labelledby={id} className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[12px] leading-4 text-ink-tertiary">
        <h3 id={id} className="font-medium">{title}</h3>
        {value && <span className="tabular-nums">{value}</span>}
      </div>
      {children}
    </section>
  );
}
