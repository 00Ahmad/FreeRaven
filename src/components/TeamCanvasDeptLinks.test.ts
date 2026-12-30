// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { departmentPairKey } from "@/lib/cross-dept-handoff";
import { loadLocale, setLocale } from "@/lib/i18n";
import { computerStateLabel } from "@/lib/office/computer-state";
import { deptLinkLabel, deptLinkLabelSize } from "./TeamCanvasDeptLinks";

const live = new Map([[departmentPairKey("Sales", "Studio"), { from: "Sales", to: "Studio", state: "running" as const }]]);
const line = { from: "Sales", to: "Studio", mode: "all" as const };

afterEach(() => { setLocale("en"); });

it("says which way work goes, with the arrow pointing the way the language reads", async () => {
  expect(deptLinkLabel(line, live)).toBe("Sales → Studio · Working");
  await loadLocale("fa");
  expect(deptLinkLabel(line, live)).toContain("Sales ← Studio");
});

it("leaves room for wide characters in a label", () => {
  expect(deptLinkLabelSize("営業開発", false).width).toBeGreaterThan(deptLinkLabelSize("abcd", false).width + 15);
});

it("words a team computer's state, and says nothing for one it does not know", () => {
  expect(computerStateLabel("provisioned")).toBe("Starting");
  expect(computerStateLabel("sleeping")).toBe("Sleeping");
  expect(computerStateLabel("weird-internal")).toBeUndefined();
});
