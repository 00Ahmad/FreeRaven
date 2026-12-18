import { Check } from "lucide-react";
import { PRIVACY_DOCS_URL } from "@/lib/app-links";
import { t } from "@/lib/i18n";
import { cleanOfficeName, type WizardChoices } from "./wizard-logic";
import { WIZ_SUB, WIZ_TITLE } from "./wizard-ui";

/** The last question: here is what is about to happen, and (when the server allows it) the usage-data box. */
export function ReviewStep({ choices, set, usageData, connected }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void; usageData: boolean; connected: string[] }) {
  const name = cleanOfficeName(choices.name);
  const lines = [
    ...(name ? [t("setupWizard.review.name", { name })] : []),
    ...(connected.length ? [t("setupWizard.review.ai", { names: connected.join(", ") })] : []),
    ...(choices.localModels.length ? [t("setupWizard.review.models", { count: choices.localModels.length })] : []),
    ...(choices.mcp.length ? [t("setupWizard.review.mcp", { count: choices.mcp.length })] : []),
    ...(choices.cli.length ? [t("setupWizard.review.cli", { count: choices.cli.length })] : []),
  ];
  return (
    <>
      <h1 className={WIZ_TITLE}>{t("setupWizard.review.title")}</h1>
      <p className={WIZ_SUB}>{lines.length ? t("setupWizard.review.body") : t("setupWizard.review.bodyEmpty")}</p>
      {lines.length > 0 && (
        <ul className="mt-8 w-full rounded-[20px] border border-hairline bg-control px-5 py-2 text-left" data-review="">
          {lines.map((line) => (
            <li key={line} className="flex items-center gap-3 border-b border-hairline py-3 text-[15px] text-ink last:border-b-0">
              <Check size={16} strokeWidth={2.5} className="shrink-0 text-success" aria-hidden="true" />{line}
            </li>
          ))}
        </ul>
      )}
      {usageData && (
        <label className="mt-8 flex max-w-[420px] cursor-pointer items-start gap-2.5 text-left text-[13px] leading-[19px] text-ink-tertiary">
          <input type="checkbox" data-welcome-usage-data="" checked={choices.usageData} onChange={(event) => set({ usageData: event.target.checked })} className="wiz-focus mt-0.5 size-4 shrink-0 accent-accent" />
          <span>{t("onboarding.welcome.usageData")}{" "}
            <a href={PRIVACY_DOCS_URL} target="_blank" rel="noopener noreferrer" className="text-accent-text hover:underline">{t("onboarding.welcome.usageDataLink")}</a></span>
        </label>
      )}
    </>
  );
}
