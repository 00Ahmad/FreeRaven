import { t } from "@/lib/i18n";

export const departmentName = (key: string, departments: ReadonlyArray<{ key: string; name: string }>): string =>
  departments.find((each) => each.key === key)?.name || key || t("teamSettings.general");
