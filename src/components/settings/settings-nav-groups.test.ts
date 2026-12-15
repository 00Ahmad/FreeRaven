import { describe, expect, it } from "vitest";
import { SETTINGS_PAGE_IDS } from "./settings-pages";
import { IDENTITY_PAGES, SETTINGS_NAV_GROUPS, settingsNavGroups } from "./settings-nav-groups";

describe("settingsNavGroups", () => {
  it("lists every page once, apart from General, which Advanced draws on the app page", () => {
    const listed = [...IDENTITY_PAGES, ...SETTINGS_NAV_GROUPS.flatMap((group) => group.pages)];
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(SETTINGS_PAGE_IDS.filter((page) => page !== "general").sort());
  });

  it("keeps only pages shown here and drops a group left empty", () => {
    const groups = settingsNavGroups(new Set(["app", "ai", "vault"]));
    expect(groups.map((group) => [group.id, group.pages])).toEqual([["app", ["app"]], ["work", ["ai", "vault"]]]);
  });

  it("puts People, Installations and Features under the Admins heading", () => {
    const admins = settingsNavGroups(new Set(["people", "features"])).find((group) => group.id === "admins");
    expect(admins).toMatchObject({ heading: "people.roleAdmin", pages: ["people", "features"] });
  });
});
