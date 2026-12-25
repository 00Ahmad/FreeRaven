import type { OfficeGoal } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { goalDepartments } from "./departments";

export interface MapFrameInput {
  key: string;
  name: string;
  goals: OfficeGoal[];
}

interface Department { key: string; name: string }

export function mapFrames(goals: readonly OfficeGoal[], departments: readonly Department[], shown: string | null): MapFrameInput[] {
  const frames = new Map<string, MapFrameInput>();
  const known = new Map(departments.map((each) => [each.key, each]));
  for (const { key, name } of departments) frames.set(key, { key, name, goals: [] });
  for (const goal of new Map(goals.map((each) => [each.id, each])).values()) {
    const key = shown ?? goalDepartments(goal)[0] ?? "";
    const frame = frames.get(key) ?? { key, name: known.get(key)?.name ?? (key || t("teamSettings.general")), goals: [] };
    frame.goals.push(goal);
    frames.set(key, frame);
  }
  return [...frames.values()].filter((frame) => frame.goals.length > 0);
}
