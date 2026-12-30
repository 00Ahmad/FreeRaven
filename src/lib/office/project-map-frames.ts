import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { goalDepartments, rowDepartment } from "./departments";

export interface MapFrameInput {
  key: string;
  name: string;
  goals: OfficeGoal[];
  /** Finished requests one bot did alone in this department. */
  singles: OfficeWorkRow[];
  /** By goal id: the other departments a goal of this frame has work in. */
  alsoIn: Record<string, string[]>;
}

interface Department { key: string; name: string }

export function mapFrames(goals: readonly OfficeGoal[], departments: readonly Department[], shown: string | null, singles: readonly OfficeWorkRow[] = []): MapFrameInput[] {
  const frames = new Map<string, MapFrameInput>();
  const known = new Map(departments.map((each) => [each.key, each]));
  const nameOf = (key: string) => known.get(key)?.name ?? (key || t("teamSettings.general"));
  const frameOf = (key: string): MapFrameInput => {
    const frame = frames.get(key) ?? { key, name: nameOf(key), goals: [], singles: [], alsoIn: {} };
    frames.set(key, frame);
    return frame;
  };
  for (const { key } of departments) frameOf(key);
  for (const goal of new Map(goals.map((each) => [each.id, each])).values()) {
    const all = goalDepartments(goal);
    const key = shown ?? all[0] ?? "";
    const frame = frameOf(key);
    frame.goals.push(goal);
    const others = all.filter((each) => each !== key).map(nameOf);
    if (others.length) frame.alsoIn[goal.id] = others;
  }
  for (const row of singles) frameOf(shown ?? rowDepartment(row)).singles.push(row);
  return [...frames.values()].filter((frame) => frame.goals.length > 0 || frame.singles.length > 0);
}
