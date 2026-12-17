import { describe, expect, it } from "vitest";
import { activityBarShown, activityIds, activityLayout, nextActivityIndex, type ActivityContext } from "./activity-bar";

const base: ActivityContext = { advanced: false, skillBurger: false, team: false, files: false, inbox: false, webPanels: [] };

const reach = (context: ActivityContext) => { const { top, bottom } = activityLayout(context); return activityIds([...top, ...bottom]); };

describe("activityLayout", () => {
  it("puts five core places on the bar, with Inbox and Settings pinned at the bottom", () => {
    const { top, bottom } = activityLayout({ ...base, inbox: true });
    expect(top.map((each) => each.id)).toEqual(["bullpen", "team-map", "bots", "tools", "automations", "workspace"]);
    expect(bottom.map((each) => each.id)).toEqual(["inbox", "settings"]);
  });

  it("keeps every tool the sidebar lists reachable, adding the conditional ones only when they apply", () => {
    const plain = reach(base);
    for (const id of ["automations", "skills", "apps", "vscode", "keychain", "work", "published-apps", "announcements", "library", "cli", "ai", "botLibrary", "builder"] as const) expect(plain).toContain(id);
    for (const id of ["skill-burgers", "files", "team-files", "inbox"] as const) expect(plain).not.toContain(id);
    const full = reach({ advanced: true, skillBurger: true, team: true, files: true, inbox: true, webPanels: [{ id: "a" }] });
    for (const id of ["skill-burgers", "files", "team-files", "inbox", "web-panel:a"] as const) expect(full).toContain(id);
  });

  it("shows web panels and skill burgers in Advanced only", () => {
    const ids = reach({ ...base, skillBurger: true, webPanels: [{ id: "a" }] });
    expect(ids).not.toContain("skill-burgers");
    expect(ids).not.toContain("web-panel:a");
  });

  it("never offers an empty section", () => {
    const { top } = activityLayout(base);
    for (const entry of top) if (entry.kind === "group") for (const section of entry.sections) expect(section.ids.length).toBeGreaterThan(0);
  });

  it("lists each place once", () => {
    const ids = reach({ advanced: true, skillBurger: true, team: true, files: true, inbox: true, webPanels: [{ id: "a" }, { id: "b" }] });
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("activityBarShown", () => {
  const office = { welcome: false, firstRun: false, calendarFocus: false, cloudAdd: false };
  it("shows inside an office", () => expect(activityBarShown(office)).toBe(true));
  it.each(["welcome", "firstRun", "calendarFocus", "cloudAdd"] as const)("hides while %s", (key) => expect(activityBarShown({ ...office, [key]: true })).toBe(false));
});

describe("nextActivityIndex", () => {
  it("wraps with the arrows and jumps with Home and End", () => {
    expect(nextActivityIndex("ArrowDown", 2, 3)).toBe(0);
    expect(nextActivityIndex("ArrowUp", 0, 3)).toBe(2);
    expect(nextActivityIndex("Home", 2, 3)).toBe(0);
    expect(nextActivityIndex("End", 0, 3)).toBe(2);
    expect(nextActivityIndex("a", 0, 3)).toBeNull();
    expect(nextActivityIndex("ArrowDown", 0, 0)).toBeNull();
  });
});
