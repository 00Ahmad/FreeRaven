import { describe, expect, it } from "vitest";

import type { WorkspaceSkillItem, WorkspaceSkillsSnapshot } from "../../../shared/workspace-skills";
import {
  breadcrumbsForLocation,
  foldersForLocation,
  nextScopeForTransfer,
  isMergedBotRow,
  isWritableLocation,
  parentLocation,
  shortSourceLabel,
  skillsForLocation,
} from "./finder-model";
import { classifyPastedText } from "./finder-drop";
import { buildFileTree } from "./finder-tree";

const SAMPLE_SKILLS: WorkspaceSkillItem[] = [
  {
    id: "ws:code-review",
    name: "code-review",
    description: "Review PRs",
    origin: "workspace",
    source: "Created here",
    sourceKind: "created",
    enabled: true,
    scope: { allBots: true, departments: [], bots: [] },
    botOff: [],
    editable: true,
    readOnly: false,
    warnings: [],
    files: ["SKILL.md"],
    importedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "ws:sales-pitch",
    name: "sales-pitch",
    description: "Draft outreach",
    origin: "workspace",
    source: "Created here",
    sourceKind: "created",
    enabled: true,
    scope: { allBots: false, departments: ["Sales"], bots: [] },
    botOff: [],
    editable: true,
    readOnly: false,
    warnings: [],
    files: ["SKILL.md", "templates/email.md"],
    importedAt: "2026-01-01T00:00:00Z",
  },
];

const SNAPSHOT: WorkspaceSkillsSnapshot = {
  skills: SAMPLE_SKILLS,
  computerLocations: [{ id: "hermes", source: "hermes", label: "Hermes", path: "/tmp/.hermes/skills", count: 0, exists: true }],
  linkedFolders: [],
  localAvailable: true,
};

const BOTS = [
  { id: "b-eng", name: "Maya", section: "Engineering" },
  { id: "b-sales", name: "Theo", section: "Sales" },
];

function botCopy(botId: string, name: string, enabled = true): WorkspaceSkillItem {
  return {
    id: `bot:${botId}:${name}`,
    name,
    description: `${name} skill`,
    origin: "bot",
    containerId: botId,
    source: "learn:github.com/acme/skills/skills/" + name,
    sourceKind: "created",
    enabled,
    scope: { allBots: false, departments: [], bots: [botId] },
    botOff: [],
    editable: true,
    readOnly: false,
    warnings: [],
    files: ["SKILL.md"],
    importedAt: "2026-01-01T00:00:00Z",
  };
}

const WITH_BOT_COPIES: WorkspaceSkillsSnapshot = {
  ...SNAPSHOT,
  skills: [
    ...SAMPLE_SKILLS,
    botCopy("b-eng", "level-design", false),
    botCopy("b-sales", "level-design", true),
    botCopy("b-sales", "pitch-deck"),
    botCopy("b-eng", "code-review"),
  ],
};

describe("Skills Finder merged bot copies", () => {
  it("shows a skill several bots learned once, listing every bot that has it", () => {
    const rows = skillsForLocation({ kind: "root" }, WITH_BOT_COPIES, BOTS);
    expect(rows.map((s) => s.name)).toEqual(["code-review", "sales-pitch", "level-design", "pitch-deck", "code-review"]);
    const merged = rows.find((s) => s.name === "level-design")!;
    expect(merged.id).toBe("bot:b-eng:level-design");
    expect(merged.scope).toEqual({ allBots: false, departments: [], bots: ["b-eng", "b-sales"] });
    expect(merged.enabled).toBe(true);
    expect(merged.readOnly).toBe(true);
    expect(merged.editable).toBe(false);
  });

  it("tells a merged row apart from a bot's own copy", () => {
    const rows = skillsForLocation({ kind: "root" }, WITH_BOT_COPIES, BOTS);
    expect(isMergedBotRow(rows.find((s) => s.name === "level-design")!)).toBe(true);
    expect(isMergedBotRow(rows.find((s) => s.name === "pitch-deck")!)).toBe(false);
    expect(isMergedBotRow(SAMPLE_SKILLS[0]!)).toBe(false);
  });

  it("leaves a skill only one bot learned untouched", () => {
    const rows = skillsForLocation({ kind: "root" }, WITH_BOT_COPIES, BOTS);
    expect(rows.find((s) => s.name === "pitch-deck")).toEqual(botCopy("b-sales", "pitch-deck"));
  });

  it("still shows a bot its own copy", () => {
    const rows = skillsForLocation({ kind: "bot", botId: "b-eng" }, WITH_BOT_COPIES, BOTS);
    expect(rows.find((s) => s.name === "level-design")).toEqual(botCopy("b-eng", "level-design", false));
  });

  it("splits the library from what bots learned", () => {
    expect(skillsForLocation({ kind: "library" }, WITH_BOT_COPIES, BOTS).map((s) => s.name)).toEqual(["code-review", "sales-pitch"]);
    expect(skillsForLocation({ kind: "learned" }, WITH_BOT_COPIES, BOTS).map((s) => s.name)).toEqual(["level-design", "pitch-deck", "code-review"]);
    expect(isWritableLocation({ kind: "library" })).toBe(true);
    expect(isWritableLocation({ kind: "learned" })).toBe(false);
  });

  it("names the library and learned folders in breadcrumbs", () => {
    const labels = { root: "Skills", allBots: "All bots", library: "Library", learned: "Learned by bots" };
    expect(breadcrumbsForLocation({ kind: "library" }, WITH_BOT_COPIES, BOTS, labels).map((c) => c.label)).toEqual(["Skills", "Library"]);
    expect(breadcrumbsForLocation({ kind: "learned" }, WITH_BOT_COPIES, BOTS, labels).map((c) => c.label)).toEqual(["Skills", "Learned by bots"]);
  });
});

describe("shortSourceLabel", () => {
  const chat = "Written in a chat";
  it.each([
    ["learn:github.com/addyosmani/agent-skills/skills/accessibility-engineering", "addyosmani/agent-skills"],
    ["learn:github.com/addyosmani/agent-skills@main/skills/x", "addyosmani/agent-skills"],
    ["learn:https://github.com/owner/repo/tree/main/skills/x", "owner/repo"],
    ["github.com/vercel-labs/skills/skills/find-skills", "vercel-labs/skills"],
    ["learn:github.com/sjy051/music-composition", "sjy051/music-composition"],
    ["learn:github.com/owner/repo@v2", "owner/repo"],
    ["learn:conversation", chat],
    ["Created here", "Created here"],
    ["learn:skills.sh/acme/tools", "skills.sh/acme/tools"],
  ])("shortens %s", (source, expected) => {
    expect(shortSourceLabel(source, chat)).toBe(expected);
  });
});

describe("Skills Finder model", () => {
  it("computes parent folders and breadcrumbs cleanly", () => {
    const skillLoc = { kind: "skill" as const, skillId: "ws:sales-pitch", parent: { kind: "department" as const, department: "Sales" } };
    expect(parentLocation(skillLoc)).toEqual({ kind: "department", department: "Sales" });
    expect(parentLocation({ kind: "department", department: "Sales" })).toEqual({ kind: "root" });
    expect(parentLocation({ kind: "root" })).toBeNull();

    const crumbs = breadcrumbsForLocation(skillLoc, SNAPSHOT, BOTS, { root: "Skills", allBots: "All bots", library: "Library", learned: "Learned by bots" });
    expect(crumbs.map((c) => c.label)).toEqual(["Skills", "Sales", "sales-pitch"]);

    expect(parentLocation({ kind: "bot", botId: "b-eng" }, BOTS)).toEqual({ kind: "department", department: "Engineering" });
    const botCrumbs = breadcrumbsForLocation({ kind: "bot", botId: "b-eng" }, SNAPSHOT, BOTS, { root: "Skills", allBots: "All bots", library: "Library", learned: "Learned by bots" });
    expect(botCrumbs.map((c) => c.label)).toEqual(["Skills", "Engineering", "Maya"]);

    const deptFolders = foldersForLocation({ kind: "department", department: "Engineering" }, SNAPSHOT, ["Engineering", "Sales"], BOTS, {
      allBots: "All bots", workspaceSubtitle: "Workspace", departmentSubtitle: "Department", botSubtitle: "Bot",
    });
    expect(deptFolders.map((f) => f.label)).toEqual(["Maya"]);
  });

  it("filters skills by workspace, department, and bot folder", () => {
    expect(skillsForLocation({ kind: "root" }, SNAPSHOT, BOTS)).toEqual(SNAPSHOT.skills);
    expect(skillsForLocation({ kind: "all-bots" }, SNAPSHOT, BOTS).map((s) => s.name)).toEqual(["code-review"]);
    expect(skillsForLocation({ kind: "department", department: "Sales" }, SNAPSHOT, BOTS).map((s) => s.name)).toEqual(["code-review", "sales-pitch"]);
    expect(skillsForLocation({ kind: "bot", botId: "b-eng" }, SNAPSHOT, BOTS).map((s) => s.name)).toEqual(["code-review"]);
    expect(skillsForLocation({ kind: "bot", botId: "b-sales" }, SNAPSHOT, BOTS).map((s) => s.name)).toEqual(["code-review", "sales-pitch"]);
  });

  it("updates scopes cleanly on copy vs cut transfers", () => {
    const copied = nextScopeForTransfer(
      { allBots: false, departments: ["Sales"], bots: [] },
      { kind: "department", department: "Engineering" },
      "copy",
      { kind: "department", department: "Sales" },
    );
    expect(copied).toEqual({ allBots: false, departments: ["Engineering", "Sales"], bots: [] });

    const moved = nextScopeForTransfer(
      { allBots: false, departments: ["Sales"], bots: [] },
      { kind: "department", department: "Engineering" },
      "cut",
      { kind: "department", department: "Sales" },
    );
    expect(moved).toEqual({ allBots: false, departments: ["Engineering"], bots: [] });

    expect(nextScopeForTransfer(moved, { kind: "all-bots" }, "cut")).toEqual({ allBots: true, departments: [], bots: [] });

    const toCloud = nextScopeForTransfer(moved, { kind: "device", deviceId: "cloud" }, "cut", { kind: "department", department: "Engineering" });
    expect(toCloud).toEqual({ allBots: false, departments: [], bots: [], devices: ["cloud"] });
    const copiedToVps = nextScopeForTransfer(toCloud, { kind: "device", deviceId: "vps:prod" }, "copy", { kind: "device", deviceId: "cloud" });
    expect(copiedToVps).toEqual({ allBots: false, departments: [], bots: [], devices: ["cloud", "vps:prod"] });
    const movedToVps = nextScopeForTransfer(toCloud, { kind: "device", deviceId: "vps:prod" }, "cut", { kind: "device", deviceId: "cloud" });
    expect(movedToVps).toEqual({ allBots: false, departments: [], bots: [], devices: ["vps:prod"] });
    expect(nextScopeForTransfer(movedToVps, { kind: "department", department: "Sales" }, "cut", { kind: "device", deviceId: "vps:prod" }))
      .toEqual({ allBots: false, departments: ["Sales"], bots: [] });
    expect(nextScopeForTransfer(movedToVps, { kind: "bot", botId: "maya" }, "cut", { kind: "device", deviceId: "vps:prod" }))
      .toEqual({ allBots: false, departments: [], bots: ["maya"] });
  });

  it("classifies pasted CLI commands, URLs, and raw SKILL.md markdown", () => {
    expect(classifyPastedText("npx skills add vercel-labs/skills --skill pr-review")).toEqual({
      kind: "source",
      source: "npx skills add vercel-labs/skills --skill pr-review",
    });
    expect(classifyPastedText("https://skills.sh/acme/tools/deploy")).toEqual({
      kind: "source",
      source: "https://skills.sh/acme/tools/deploy",
    });
    expect(classifyPastedText("---\nname: demo\ndescription: Demo\n---\nHello")).toEqual({
      kind: "markdown",
      text: "---\nname: demo\ndescription: Demo\n---\nHello",
    });
    expect(classifyPastedText("just normal chat text")).toBeNull();
  });

  it("builds a nested file tree with SKILL.md pinned first and folders sorted cleanly", () => {
    const tree = buildFileTree(["scripts/lib/auth.mjs", "scripts/sync.mjs", "references/api.md", "SKILL.md"]);
    expect(tree.map((n) => `${n.kind}:${n.name}`)).toEqual(["file:SKILL.md", "dir:references", "dir:scripts"]);
    const scripts = tree[2]!;
    expect(scripts.kind).toBe("dir");
    if (scripts.kind === "dir") {
      expect(scripts.children.map((n) => `${n.kind}:${n.name}`)).toEqual(["dir:lib", "file:sync.mjs"]);
    }
  });
});
