import { X } from "lucide-react";

import { t } from "@/lib/i18n";
import type { SkillScope, WorkspaceSkillItem } from "../../../shared/workspace-skills";
import { Select } from "../Select";
import { Switch } from "../SettingsPrimitives";
import { scopeWithEveryBot, scopeWithMember, type FinderBotSummary } from "./finder-model";

const CHIP = "flex items-center gap-1 rounded-full bg-control px-2 py-0.5 text-[12px] text-ink";
const CHIP_REMOVE = "flex size-5 items-center justify-center rounded-full text-ink-secondary hover:bg-danger/10 hover:text-danger disabled:opacity-40 touch:size-6";

export function SkillAvailability({ skill, summary, bots, departments, busy, onChange }: {
  skill: WorkspaceSkillItem;
  summary: string;
  bots: readonly FinderBotSummary[];
  departments: readonly string[];
  busy: boolean;
  onChange: (next: SkillScope) => void;
}) {
  const heading = <span className="text-[12px] font-medium text-ink-tertiary">{t("skillsFinder.availableTo")}</span>;
  if (skill.origin !== "workspace") {
    return (
      <section data-skill-availability="read-only" className="flex flex-col gap-1">
        {heading}
        <span className="text-[13px] text-ink">{summary}</span>
      </section>
    );
  }
  const { scope } = skill;
  const botName = (id: string) => bots.find((bot) => bot.id === id)?.name ?? id;
  const addableBots = bots.filter((bot) => !scope.bots.includes(bot.id));
  const addableDepartments = departments.filter((name) => !scope.departments.includes(name));
  return (
    <section data-skill-availability className="flex flex-col gap-2">
      {heading}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-inset px-2.5 py-2">
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-ink">{t("skills.library.everyBot")}</div>
          <div className="text-[12px] text-ink-secondary">{t("skills.library.everyBotHint")}</div>
        </div>
        <Switch checked={scope.allBots} aria-label={t("skills.library.everyBot")} disabled={busy} onClick={() => onChange(scopeWithEveryBot(scope, !scope.allBots))} />
      </div>
      {!scope.allBots && (
        <>
          <div className="flex flex-wrap items-center gap-1.5" data-skill-availability-bots>
            {scope.bots.map((id) => (
              <span key={id} className={CHIP}>
                <span className="max-w-40 truncate">{botName(id)}</span>
                <button type="button" disabled={busy} onClick={() => onChange(scopeWithMember(scope, "bots", id, false))}
                  aria-label={t("skills.library.removeAssignment", { bot: botName(id) })} title={t("skills.library.removeAssignment", { bot: botName(id) })} className={CHIP_REMOVE}>
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
            {addableBots.length > 0 && (
              <Select size="sm" value="" disabled={busy} aria-label={`${t("skills.library.assignLabel")}: ${skill.name}`} className="max-w-45"
                onChange={(e) => { if (e.target.value) onChange(scopeWithMember(scope, "bots", e.target.value, true)); }}>
                <option value="">{t("skills.library.assignPickBot")}</option>
                {addableBots.map((bot) => <option key={bot.id} value={bot.id}>{bot.name}</option>)}
              </Select>
            )}
          </div>
          {(departments.length > 0 || scope.departments.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5" data-skill-availability-departments>
              {scope.departments.map((name) => (
                <span key={name} className={CHIP}>
                  <span className="max-w-40 truncate">{name}</span>
                  <button type="button" disabled={busy} onClick={() => onChange(scopeWithMember(scope, "departments", name, false))}
                    aria-label={t("skills.library.removeDepartment", { department: name })} title={t("skills.library.removeDepartment", { department: name })} className={CHIP_REMOVE}>
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
              {addableDepartments.length > 0 && (
                <Select size="sm" value="" disabled={busy} aria-label={`${t("skills.library.addDepartment")}: ${skill.name}`} className="max-w-45"
                  onChange={(e) => { if (e.target.value) onChange(scopeWithMember(scope, "departments", e.target.value, true)); }}>
                  <option value="">{t("skills.library.addDepartment")}</option>
                  {addableDepartments.map((name) => <option key={name} value={name}>{name}</option>)}
                </Select>
              )}
            </div>
          )}
          {scope.bots.length === 0 && scope.departments.length === 0 && !(scope.devices?.length) && (
            <span className="text-[12px] text-ink-secondary">{t("skills.library.notAssigned")}</span>
          )}
        </>
      )}
    </section>
  );
}
