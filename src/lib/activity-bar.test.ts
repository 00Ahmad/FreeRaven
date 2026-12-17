import { describe, expect, it } from "vitest";
import { activityBarShown, activityLayout, nextActivityIndex, type ActivityContext } from "./activity-bar";

const base: ActivityContext = { advanced: false, skillBurger: false, team: false, files: false, inbox: false, webPanels: [] };

describe("activityLayout", () => {
  it("starts with the Bullpen and Team Map, then the libraries, and pins Settings alone at the bottom", () => {
    const { top, bottom } = activityLayout(base);
    expect(top.slice(0, 7)).toEqual(["bullpen", "team-map", "library", "cli", "ai", "botLibrary", "builder"]);
    expect(bottom).toEqual(["settings"]);
    expect(top).not.toContain("settings");
  });

  it("keeps every tool the sidebar lists, adding the conditional ones only when they apply", () => {
    const plain = activityLayout(base).top;
    for (const id of ["automations", "skills", "apps", "vscode", "keychain", "work", "published-apps", "announcements"] as const) expect(plain).toContain(id);
    for (const id of ["skill-burgers", "files", "team-files", "inbox"] as const) expect(plain).not.toContain(id);
    const full = activityLayout({ advanced: true, skillBurger: true, team: true, files: true, inbox: true, webPanels: [{ id: "a" }] }).top;
    for (const id of ["skill-burgers", "files", "team-files", "inbox", "web-panel:a"] as const) expect(full).toContain(id);
  });

  it("shows web panels and skill burgers in Advanced only", () => {
    const top = activityLayout({ ...base, skillBurger: true, webPanels: [{ id: "a" }] }).top;
    expect(top).not.toContain("skill-burgers");
    expect(top).not.toContain("web-panel:a");
  });

  it("lists each icon once", () => {
    const { top, bottom } = activityLayout({ advanced: true, skillBurger: true, team: true, files: true, inbox: true, webPanels: [{ id: "a" }, { id: "b" }] });
    expect(new Set([...top, ...bottom]).size).toBe(top.length + bottom.length);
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
