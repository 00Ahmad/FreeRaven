import { describe, expect, it } from "vitest";
import { activityBarShown, activityIds, activityLayout, nextActivityIndex, type ActivityContext } from "./activity-bar";

const base: ActivityContext = { advanced: false, skillBurger: false, team: false, files: false, inbox: false, webPanels: [] };

const reach = (context: ActivityContext) => { const { top, bottom } = activityLayout(context); return activityIds([...top, bottom]); };

describe("activityLayout", () => {
  it("puts Work under the Bullpen and Workflows under Work, both kinds of apps beside MCP and CLI, and AI subscriptions last, with nothing at the foot", () => {
    const { top, bottom } = activityLayout({ ...base, inbox: true });
    expect(top[0]).toEqual(["bullpen", "work", "workflows"]);
    expect(top[1]).toEqual(["library", "cli", "apps", "published-apps"]);
    expect(top[3]).toEqual(["ai"]);
    expect(top).toHaveLength(4);
    expect(bottom).toEqual([]);
  });

  it("puts Automations right under Skill maker, or under Skills while Skill maker is off", () => {
    expect(activityLayout({ ...base, skillBurger: true }).top[2]).toEqual(["botLibrary", "builder", "skills", "skill-burgers", "automations", "vscode", "keychain"]);
    expect(activityLayout(base).top[2]).toEqual(["botLibrary", "builder", "skills", "automations", "vscode", "keychain"]);
  });

  it("leaves out Team map, Announcements, Inbox, Settings, Extensions and the account", () => {
    const ids = reach({ advanced: true, skillBurger: true, team: true, files: true, inbox: true, webPanels: [] });
    for (const id of ["team-map", "announcements", "inbox", "settings", "extensions", "account"] as const) expect(ids).not.toContain(id);
  });

  it("keeps every tool the sidebar lists reachable, adding the conditional ones only when they apply", () => {
    const plain = reach(base);
    for (const id of ["automations", "skills", "apps", "vscode", "keychain", "work", "workflows", "published-apps", "library", "cli", "ai", "botLibrary", "builder"] as const) expect(plain).toContain(id);
    for (const id of ["skill-burgers", "files", "team-files"] as const) expect(plain).not.toContain(id);
    const full = reach({ advanced: true, skillBurger: true, team: true, files: true, inbox: true, webPanels: [{ id: "a" }] });
    for (const id of ["skill-burgers", "files", "team-files", "web-panel:a"] as const) expect(full).toContain(id);
  });

  it("shows web panels in Advanced only, and skill burgers whenever the feature is on", () => {
    const ids = reach({ ...base, skillBurger: true, webPanels: [{ id: "a" }] });
    expect(ids).toContain("skill-burgers");
    expect(ids).not.toContain("web-panel:a");
  });

  it("never offers an empty run", () => {
    for (const run of activityLayout(base).top) expect(run.length).toBeGreaterThan(0);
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
