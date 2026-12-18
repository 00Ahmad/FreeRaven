import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { OFFICE_COLORS, OFFICE_NAME_LIMIT, OFFICE_SUGGESTIONS, type OfficeColor, type WizardChoices } from "./wizard-logic";
import { WIZ_SUB, WIZ_TITLE } from "./wizard-ui";

const SWATCH_CSS: Record<OfficeColor, string> = { blue: "#3b82f6", green: "#14b8a6", amber: "#eab308", rose: "#ef4444", violet: "#a855f7", slate: "#64748b" };

/** "Name your office": one big field, a few friendly ideas, and a colour. Saved when the person continues. */
export function NameStep({ choices, set, error }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void; error: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const accent = choices.color ? SWATCH_CSS[choices.color] : "var(--color-accent)";
  return (
    <>
      <h1 className={WIZ_TITLE}>{t("setupWizard.name.title")}</h1>
      <p className={WIZ_SUB}>{t("setupWizard.name.body")}</p>
      <div className="mt-10 w-full">
        <input ref={input} value={choices.name} maxLength={OFFICE_NAME_LIMIT} spellCheck={false} autoComplete="off"
          data-wizard-name="" aria-label={t("setupWizard.name.label")} aria-invalid={error ? true : undefined} aria-describedby={error ? "wizard-name-error" : undefined}
          placeholder={t("setupWizard.name.placeholder")} onChange={(event) => set({ name: event.target.value })}
          className="wiz-focus h-16 w-full rounded-[20px] border border-hairline bg-control px-6 text-center text-[26px] font-medium tracking-[-0.015em] text-ink caret-accent transition-[border-color,box-shadow] duration-200 placeholder:text-ink-tertiary/70 focus:border-transparent focus:shadow-[0_0_0_3px_var(--wiz-accent)] focus:outline-none motion-reduce:transition-none"
          style={{ "--wiz-accent": accent } as React.CSSProperties} />
        <p id="wizard-name-error" role="alert" className={cn("mt-2 h-5 text-[14px] text-danger", !error && "invisible")}>{error ?? " "}</p>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label={t("setupWizard.name.ideas")}>
        {OFFICE_SUGGESTIONS.map((idea) => (
          <button key={idea} type="button" data-name-idea={idea} onClick={() => set({ name: idea })}
            className={cn("wiz-lift wiz-focus rounded-full border px-4 py-1.5 text-[14px] text-ink-secondary hover:text-ink", choices.name === idea ? "border-accent bg-accent/10 text-ink" : "border-hairline bg-control")}>
            {idea}
          </button>
        ))}
      </div>
      <fieldset className="mt-10 flex flex-col items-center gap-3">
        <legend className="mb-3 text-[13px] text-ink-tertiary">{t("setupWizard.name.color")}</legend>
        <div className="flex gap-3">
          {OFFICE_COLORS.map((color) => {
            const on = choices.color === color;
            return (
              <button key={color} type="button" data-office-color={color} aria-pressed={on} aria-label={t(`setupWizard.name.colors.${color}`)} title={t(`setupWizard.name.colors.${color}`)}
                onClick={() => set({ color: on ? null : color })}
                className="wiz-lift wiz-focus relative flex size-9 items-center justify-center rounded-full" style={{ background: SWATCH_CSS[color] }}>
                {on && <Check size={16} strokeWidth={3} className="wiz-pop text-white" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}
