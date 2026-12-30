import { describe, expect, it } from "vitest";

import { setLocale } from "./i18n";
import { buildTeamMapEdges, buildTeamMapSections, foldDepartment, statusSince, teamMapBotCount, teamMapHealthByBot, teamMapLineLabel, teamMapPath, teamMapStatus, type TeamMapSnapshot } from "./team-map";

const bots = [
  { id: "chief", name: "Atlas", section: "Work", chiefOfStaff: true, busy: true },
  { id: "maker", name: "Pixel", section: "Work" },
  { id: "home", name: "Mochi" },
  { id: "archived", name: "Old", hidden: true },
];

describe("team map projection", () => {
  it("shows persisted empty teams alongside legacy bot membership", () => {
    expect(buildTeamMapSections(bots, ["Empty", "Work"]).map(({ key, members }) => [key, members.length]))
      .toEqual([["Work", 1], ["", 1], ["Empty", 0]]);
  });
  it("groups visible bots by section and separates chiefs", () => {
    expect(buildTeamMapSections(bots)).toEqual([
      { key: "Work", name: "Work", chiefs: [bots[0]], members: [bots[1]] },
      { key: "", name: "General", chiefs: [], members: [bots[2]] },
    ]);
  });

  it("keeps the unsectioned team distinct from a section literally named General", () => {
    const projected = buildTeamMapSections([
      { id: "none", name: "Unsectioned" },
      { id: "named", name: "Named", section: " General " },
    ]);
    expect(projected.map(({ key, name }) => ({ key, name }))).toEqual([
      { key: "", name: "General" },
      { key: "General", name: "General" },
    ]);
    setLocale("pt-br");
    expect(buildTeamMapSections([{ id: "none", name: "Unsectioned" }])[0]!.name, "the fallback in the app language").toBe("Geral");
    setLocale("en");
  });

  it("draws one line per direction with its counts, and past chats only when asked", () => {
    const snapshot: TeamMapSnapshot = {
      collaborations: [{ groupId: "channel", botIds: ["chief", "maker"], lastAt: 10 }, { groupId: "old", botIds: ["chief", "home"], lastAt: 5 }],
      queued: [{ sourceBotId: "chief", targetBotId: "maker", reason: "design" }, { sourceBotId: "maker", targetBotId: "chief" }],
      running: [{ sourceBotId: "chief", targetBotId: "maker", threadId: "task" }],
    };
    expect(buildTeamMapEdges(bots, snapshot)).toEqual([
      { sourceBotId: "chief", targetBotId: "maker", state: "running", running: 1, queued: 1, reason: "design", threadId: "task" },
      { sourceBotId: "maker", targetBotId: "chief", state: "queued", running: 0, queued: 1 },
    ]);
    expect(buildTeamMapEdges(bots, snapshot, true).map(({ sourceBotId, targetBotId, state }) => `${sourceBotId}>${targetBotId} ${state}`), "a pair with live work draws no chat line")
      .toEqual(["chief>maker running", "maker>chief queued", "chief>home connected"]);
  });

  it("takes the server's lines when it sends them, busiest first", () => {
    const snapshot: TeamMapSnapshot = {
      collaborations: [], queued: [], running: [],
      lines: [
        { sourceBotId: "maker", targetBotId: "home", running: 0, queued: 3 },
        { sourceBotId: "chief", targetBotId: "maker", running: 2, queued: 0, threadId: "t" },
        { sourceBotId: "chief", targetBotId: "archived", running: 1, queued: 0 },
      ],
    };
    expect(buildTeamMapEdges(bots, snapshot)).toEqual([
      { sourceBotId: "chief", targetBotId: "maker", state: "running", running: 2, queued: 0, threadId: "t" },
      { sourceBotId: "maker", targetBotId: "home", state: "queued", running: 0, queued: 3 },
    ]);
  });

  it("keeps the work thread of a queued handoff so the row can open it", () => {
    const snapshot: TeamMapSnapshot = {
      collaborations: [],
      queued: [{ sourceBotId: "chief", targetBotId: "home", threadId: "home-task" }],
      running: [],
    };
    expect(buildTeamMapEdges(bots, snapshot)).toEqual([
      { sourceBotId: "chief", targetBotId: "home", state: "queued", running: 0, queued: 1, threadId: "home-task" },
    ]);
  });

  it("labels a line with what runs on it and how many wait", () => {
    expect(teamMapLineLabel({ state: "running" })).toBe("Working");
    expect(teamMapLineLabel({ state: "running", running: 1, queued: 2 })).toBe("Working · 2 waiting");
    expect(teamMapLineLabel({ state: "running", running: 3, queued: 0 })).toBe("3 working");
    expect(teamMapLineLabel({ state: "running", running: 2, queued: 4 })).toBe("2 working · 4 waiting");
    expect(teamMapLineLabel({ state: "queued", running: 0, queued: 3 })).toBe("3 waiting");
    expect(teamMapLineLabel({ state: "queued" })).toBe("Queued");
  });

  it("indexes each bot's health", () => {
    const health = teamMapHealthByBot({ collaborations: [], queued: [], running: [], bots: [{ botId: "maker", state: "working", stateSince: 4, failed: 1 }] });
    expect(health.get("maker")?.failed).toBe(1);
    expect(teamMapHealthByBot({ collaborations: [], queued: [], running: [] }).size).toBe(0);
  });

  it("folds a department being deleted into General, as the server will", () => {
    const sections = buildTeamMapSections(bots, ["Empty"]);
    expect(foldDepartment(sections, "Work").map(({ key, chiefs, members }) => [key, chiefs.length, members.length]))
      .toEqual([["", 1, 2], ["Empty", 0, 0]]);
    expect(foldDepartment(sections, "Empty").map(({ key }) => key)).toEqual(["Work", ""]);
    expect(foldDepartment(sections, null)).toBe(sections);
    const noGeneral = buildTeamMapSections([bots[1]!]);
    expect(foldDepartment(noGeneral, "Work")).toEqual([{ key: "", name: "General", chiefs: [], members: [bots[1]] }]);
  });

  it("builds the read from the office range, past chats and when the person last looked", () => {
    expect(teamMapPath("all", false, null)).toBe("/api/team-map");
    expect(teamMapPath("today", true, 1700)).toBe("/api/team-map?range=today&past=1&since=1700");
  });

  it("times a card's state only when the server saw that same state", () => {
    const working = teamMapStatus({ id: "x", name: "X", busy: true });
    expect(statusSince(working, { botId: "x", state: "working", stateSince: 40, failed: 0 })).toBe(40);
    expect(statusSince(working, { botId: "x", state: "waiting-on-you", stateSince: 40, failed: 0 })).toBeUndefined();
    expect(statusSince(working, { botId: "x", state: "idle", stateSince: 40, failed: 0 })).toBeUndefined();
    expect(statusSince(working, undefined)).toBeUndefined();
  });

  it("names a stopped engine", () => {
    expect(teamMapStatus({ id: "x", name: "X", activity: "dead" })).toEqual({ label: "AI stopped", tone: "danger" });
  });

  it("filters archived endpoints and explains live states", () => {
    const snapshot: TeamMapSnapshot = {
      collaborations: [{ groupId: "old", botIds: ["chief", "archived"], lastAt: 10 }],
      queued: [],
      running: [],
    };
    expect(buildTeamMapEdges(bots, snapshot)).toEqual([]);
    expect(teamMapStatus(bots[0])).toEqual({ label: "Working", tone: "success" });
    expect(teamMapStatus({ id: "x", name: "X", activity: "waiting-on-you" })).toEqual({
      label: "Needs you",
      tone: "warning",
    });
  });

  it("puts the site a working bot is browsing into its one status line", () => {
    expect(teamMapStatus(bots[0], "example.com")).toEqual({ label: "Browsing example.com", tone: "success", browsing: "example.com" });
    expect(teamMapStatus({ id: "x", name: "X", busy: true, activity: "waiting-on-you" }, "example.com")).toEqual({ label: "Needs you", tone: "warning" });
    expect(teamMapStatus({ id: "x", name: "X" }, "example.com")).toEqual({ label: "Ready", tone: "idle" });
  });
});

describe("team map header", () => {
  it("counts one bot in the singular", () => {
    setLocale("en");
    expect(teamMapBotCount(1)).toBe("1 bot");
    expect(teamMapBotCount(0)).toBe("0 bots");
    expect(teamMapBotCount(2)).toBe("2 bots");
  });
});
