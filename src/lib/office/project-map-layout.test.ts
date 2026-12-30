import { describe, expect, it } from "vitest";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { NOW, goal, officeWorkFixture, row } from "./office-work-fixture";
import { stackNear } from "./project-map-columns";
import { mapFrames } from "./project-map-frames";
import { goalGraph } from "./project-map-graph";
import { needingAttention } from "./project-map-rows";
import { layoutProjectMap, mapRoom, NODE_WIDTH, type MapNode, type ProjectMapLayout, type ProjectMapOptions } from "./project-map-layout";

const OPTIONS: ProjectMapOptions = { showFinished: false, showFiles: false, attention: new Set() };
const DEPARTMENTS = [{ key: "Game development", name: "Game development" }, { key: "Marketing", name: "Marketing" }];
const lead = (id = "g") => row(id, { botId: "rex", state: "waiting" });
const task = (id: string, patch: Partial<OfficeWorkRow> = {}) => row(id, { parentId: "g", ...patch });
const one = (rows: OfficeWorkRow[], patch: Partial<OfficeGoal> = {}) => goal("g", "Goal", rows, patch);
const layout = (goals: OfficeGoal[], options: Partial<ProjectMapOptions> = {}) =>
  layoutProjectMap(mapFrames(goals, DEPARTMENTS, null), { ...OPTIONS, attention: new Set(needingAttention(goals, NOW)), ...options });
const nodesOf = (map: ProjectMapLayout): MapNode[] => map.frames.flatMap((frame) => frame.goals.flatMap((each) => each.nodes));
const node = (map: ProjectMapLayout, id: string, goalId = "g") => nodesOf(map).find((each) => each.id === `${goalId}:${id}`);
const links = (map: ProjectMapLayout) => map.edges.map((edge) => [edge.from.split(":").slice(1).join(":"), edge.to.split(":").slice(1).join(":"), edge.kind]);

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
const whole = (each: MapNode): Box => ({ ...each, height: each.height + each.below });

function expectSound(map: ProjectMapLayout): void {
  const nodes = nodesOf(map);
  const byId = new Map(nodes.map((each) => [each.id, each]));
  expect(byId.size).toBe(nodes.length);
  nodes.forEach((a, index) => nodes.slice(index + 1).forEach((b) => expect(apart(whole(a), whole(b)), `${a.id} over ${b.id}`).toBe(true)));
  map.frames.forEach((a, index) => {
    map.frames.slice(index + 1).forEach((b) => expect(apart(a, b)).toBe(true));
    for (const each of a.goals.flatMap((item) => item.nodes)) {
      const box = whole(each);
      expect(box.x > a.x && box.y > a.y && box.x + box.width < a.x + a.width && box.y + box.height < a.y + a.height).toBe(true);
    }
  });
  const reached = new Set(nodes.filter((each) => each.kind === "goal" || each.kind === "single").map((each) => each.id));
  for (const edge of [...map.edges].sort((a, b) => byId.get(a.from)!.x - byId.get(b.from)!.x)) {
    const from = byId.get(edge.from)!, to = byId.get(edge.to)!;
    const start = edge.points[0]!, end = edge.points.at(-1)!;
    expect(from.goalId).toBe(to.goalId);
    expect(from.x + from.width).toBeLessThan(to.x);
    expect([start.x, end.x]).toEqual([from.x + from.width, to.x]);
    expect(start.y > from.y && start.y < from.y + from.height && end.y > to.y && end.y < to.y + to.height).toBe(true);
    for (let index = 1; index < edge.points.length - 1; index += 2) {
      const lane = { x: edge.points[index]!.x, y: edge.points[index]!.y, width: NODE_WIDTH, height: 0 };
      expect(nodes.every((each) => apart(whole(each), lane)), `${edge.id} under a card`).toBe(true);
    }
    if (reached.has(edge.from)) reached.add(edge.to);
  }
  expect(reached.size).toBe(nodes.length);
}

function randomGoal(seed: number, size: number): OfficeGoal {
  let state = seed;
  const next = (below: number) => { state = (state * 1_103_515_245 + 12_345) % 2_147_483_648; return state % below; };
  const states = ["needs-you", "working", "waiting", "done", "failed", "stopped"] as const;
  const id = () => next(12) === 0 ? "nobody" : next(8) === 0 ? "g" : `t${next(size)}`;
  return one([lead(), ...Array.from({ length: size }, (_, index) => task(`t${index}`, {
    state: states[next(states.length)]!, parentId: next(3) === 0 ? id() : "g", needs: Array.from({ length: next(4) }, id),
    files: Array.from({ length: next(5) }, (_file, place) => `f${place}.ts`), lastActivityAt: next(2) ? NOW : NOW - 3_600_000,
    ...(next(9) === 0 ? { replacedBy: id() } : {}),
  }))], { hidden: next(3) });
}

describe("stackNear", () => {
  it("keeps the order and the gap, and centres what competes for one place", () => {
    expect(stackNear([{ height: 10, want: 0 }, { height: 10, want: 100 }], 5)).toEqual([0, 100]);
    expect(stackNear([{ height: 10, want: -5 }, { height: 10, want: -5 }, { height: 10, want: -5 }], 5)).toEqual([-20, -5, 10]);
  });
});

describe("the project map's layout", () => {
  it("draws the approved picture: hand-offs from the goal, finished work folded, needs dashed and held-up ones marked", () => {
    const map = layout(officeWorkFixture().goals.slice(0, 1));
    expectSound(map);
    expect(links(map)).toEqual([
      ["space", "finished:space", "handed"], ["space", "level2", "handed"], ["space", "sound", "handed"],
      ["level2", "test", "needed"], ["sound", "test", "holding"],
    ]);
    const at = (id: string) => node(map, id, "space")!;
    expect([at("finished:space"), at("level2"), at("sound")].map((each) => each.x)).toEqual([288, 288, 288]);
    expect([at("space").x, at("test").x]).toEqual([20, 556]);
    expect(at("finished:space").y).toBeLessThan(at("level2").y);
    expect(at("finished:space")).toMatchObject({ kind: "finished", done: 1, stopped: 0 });
    expect([at("level2"), at("sound")].map((each) => each.kind === "task" && each.holding)).toEqual([0, 1]);
  });

  it.each(Array.from({ length: 20 }, (_, index) => index + 1))("fans out to %i tasks without an overlap", (count) => {
    const map = layout([one([lead(), ...Array.from({ length: count }, (_, index) => task(`t${index}`, { files: ["a.ts", "b.ts", "c.ts"] }))])], { showFiles: true });
    expectSound(map);
    expect(map.edges).toHaveLength(count);
    expect(nodesOf(map).filter((each) => each.kind === "task").map((each) => each.id)).toEqual(Array.from({ length: count }, (_, index) => `g:t${index}`));
    const fan = nodesOf(map).slice(1), goalNode = node(map, "g")!;
    const middle = (fan[0]!.y + fan.at(-1)!.y) / 2;
    expect(Math.abs(middle - goalNode.y)).toBeLessThanOrEqual(1);
  });

  it("puts each task of a chain right of the one it needs, joined to the goal at its first task only", () => {
    const map = layout([one([lead(), ...["a", "b", "c", "d"].map((id, index, all) => task(id, index ? { needs: [all[index - 1]!] } : {}))])]);
    expectSound(map);
    expect(links(map)).toEqual([["g", "a", "handed"], ["a", "b", "needed"], ["b", "c", "needed"], ["c", "d", "needed"]]);
  });

  it("goes deeper for a hand-off's own hand-offs", () => {
    const map = layout([one([lead(), task("a"), task("b", { parentId: "a" }), task("c", { parentId: "b" })])]);
    expectSound(map);
    expect(links(map)).toEqual([["g", "a", "handed"], ["a", "b", "handed"], ["b", "c", "handed"]]);
  });

  it("closes a diamond right of both sides and leads a long link around the cards between", () => {
    const map = layout([one([lead(), task("a"), task("b", { needs: ["a"] }), task("c", { needs: ["a"] }), task("d", { needs: ["b", "c", "a"] })])]);
    expectSound(map);
    expect(node(map, "d")!.x).toBeGreaterThan(node(map, "b")!.x);
    expect(map.edges.find((edge) => edge.from === "g:a" && edge.to === "g:d")!.points).toHaveLength(4);
  });

  it("survives cycles, self-needs, unknown ids and repeated rows", () => {
    const map = layout([one([
      lead(), task("a", { needs: ["b", "a", "nobody"] }), task("b", { needs: ["a", "g"] }), task("c", { parentId: "d" }), task("d", { parentId: "c" }),
      task("e", { parentId: "nobody" }), task("e", { parentId: "nobody" }), task("f", { parentId: "f" }),
    ])]);
    expectSound(map);
    expect(nodesOf(map)).toHaveLength(7);
    const chain = goalGraph(one([lead(), ...Array.from({ length: 500 }, (_, index) => task(`t${index}`, index ? { needs: [`t${index - 1}`] } : {}))]), OPTIONS);
    expect(chain.columns.get("t499")).toBe(500);
  });

  it("stays sound and gives the same map twice for any data", () => {
    for (let seed = 1; seed <= 150; seed++) {
      const goals = [randomGoal(seed, 1 + seed % 23), { ...randomGoal(seed + 1_000, 5), id: "h" }];
      const options = { showFinished: seed % 2 === 0, showFiles: seed % 3 === 0 };
      const map = layout(goals, options);
      expectSound(map);
      expect(layout(structuredClone(goals), options)).toEqual(map);
    }
  });

  it("holds every card still when only a step, a time or a question changes", () => {
    const before = layout(officeWorkFixture().goals);
    const later = officeWorkFixture();
    for (const each of later.goals.flatMap((item) => item.rows)) if (each.lastActivityAt === NOW - 20_000) each.lastActivityAt = NOW;
    const places = (map: ProjectMapLayout) => nodesOf(map).map(({ id, x, y }) => ({ id, x, y }));
    expect(places(layout(later.goals))).toEqual(places(before));
  });

  it("never draws a row that was sent again and points at its replacement instead", () => {
    const rows = [lead(), task("old", { state: "failed", replacedBy: "new" }), task("new"), task("waits", { state: "waiting", needs: ["old"] }), task("child", { parentId: "old" })];
    const map = layout([one(rows)], { showFinished: true });
    expectSound(map);
    expect(node(map, "old")).toBeUndefined();
    expect(links(map)).toEqual([["g", "new", "handed"], ["new", "child", "handed"], ["new", "waits", "needed"]]);
  });

  it("warns on a need that is stuck, only while the other row is open", () => {
    const stuck = { "needs-you": {}, working: { lastActivityAt: NOW - 3_600_000 } } as const;
    for (const [state, patch] of Object.entries(stuck)) {
      const map = layout([one([lead(), task("a", { state: state as OfficeWorkRow["state"], ...patch }), task("b", { state: "waiting", needs: ["a"] })])]);
      expect(links(map).at(-1)).toEqual(["a", "b", "holding"]);
      expect(node(map, "a")).toMatchObject({ holding: 1 });
    }
    expect(links(layout([one([lead(), task("a", { state: "failed" }), task("b", { state: "waiting", needs: ["a"] })])])).at(-1)![2]).toBe("needed");
    expect(links(layout([one([lead(), task("a"), task("b", { state: "waiting", needs: ["a"] })])])).at(-1)![2]).toBe("needed");
    expect(links(layout([one([lead(), task("a", { state: "failed" }), task("b", { state: "done", needs: ["a"] })])], { showFinished: true })).at(-1)![2]).toBe("needed");
  });

  it("folds finished work and joins what needed it, or came from it, to the goal", () => {
    const rows = [lead(), task("a", { state: "done" }), task("s", { state: "stopped" }), task("b", { needs: ["a"] }), task("c", { parentId: "a" })];
    const folded = layout([one(rows)]);
    expectSound(folded);
    expect(links(folded)).toEqual([["g", "finished:g", "handed"], ["g", "b", "handed"], ["g", "c", "handed"]]);
    expect(node(folded, "finished:g")).toMatchObject({ done: 1, stopped: 1 });
    expect(links(layout([one(rows)], { showFinished: true }))).toEqual([["g", "a", "handed"], ["g", "s", "handed"], ["a", "c", "handed"], ["a", "b", "needed"]]);
  });

  it("frames goals by department, draws a shared goal once there, and never joins two goals", () => {
    const { goals } = officeWorkFixture();
    const map = layout(goals);
    expectSound(map);
    expect(map.frames.map((frame) => [frame.name, frame.goals.map((each) => each.id)])).toEqual([["Game development", ["space", "bugs"]], ["Marketing", ["spring"]]]);
    const shown = layoutProjectMap(mapFrames(goals, DEPARTMENTS, "Game development"), OPTIONS);
    expect(shown.frames.map((frame) => frame.goals.map((each) => each.id))).toEqual([["space", "bugs", "spring"]]);
    expect(map.edges.every((edge) => edge.from.startsWith(`${edge.goalId}:`) && edge.to.startsWith(`${edge.goalId}:`))).toBe(true);
  });

  it("names the frame of a goal whose department is not on the map", () => {
    const [space] = officeWorkFixture().goals;
    expect(mapFrames([{ ...space!, departments: [""] }, { ...space!, id: "b", departments: ["Old"] }], [], null).map((frame) => frame.name)).toEqual(["General", "Old"]);
  });

  it("sets departments side by side when the room is wide, and under each other when it is not", () => {
    const { goals } = officeWorkFixture();
    const frames = mapFrames(goals, DEPARTMENTS, null);
    const at = (room?: { width: number; height: number }) => layoutProjectMap(frames, { ...OPTIONS, ...(room ? { room } : {}) }).frames.map(({ key, x, y }) => ({ key, x, y }));
    const wide = at({ width: 1600, height: 600 });
    expect(wide[1]!.x).toBeGreaterThan(wide[0]!.x);
    expect(wide[1]!.y).toBe(wide[0]!.y);
    for (const stacked of [at(), at({ width: 500, height: 600 })]) {
      expect(stacked[1]!.x).toBe(stacked[0]!.x);
      expect(stacked[1]!.y).toBeGreaterThan(stacked[0]!.y);
    }
    expectSound(layoutProjectMap(frames, { ...OPTIONS, room: { width: 1600, height: 600 } }));
  });

  it("rounds the room down in steps and has none until it is measured", () => {
    expect(mapRoom({ width: 1234, height: 789 })).toEqual({ width: 1200, height: 700 });
    expect(mapRoom({ width: 1290, height: 799 })).toEqual(mapRoom({ width: 1201, height: 700 }));
    expect(mapRoom({ width: 0, height: 0 })).toBeUndefined();
  });

  it("gathers a department's single tasks on an island below its goals, under a label", () => {
    const { goals, singles = [] } = officeWorkFixture();
    const more = [...singles, row("solo-2", { department: "Marketing" }), row("solo-3", { department: "Marketing" }), row("solo-4", { department: "Marketing" })];
    const map = layoutProjectMap(mapFrames(goals, DEPARTMENTS, null, more), OPTIONS);
    expectSound(map);
    const marketing = map.frames.find((frame) => frame.key === "Marketing")!;
    const island = marketing.goals.at(-1)!;
    expect(island.id).toBe("singles:Marketing");
    expect(island.nodes.map((each) => [each.kind, each.id])).toEqual(more.map((each) => ["single", `singles:Marketing:${each.id}`]));
    const goalBottom = Math.max(...marketing.goals[0]!.nodes.map((each) => each.y + each.height + each.below));
    expect(island.label!.y).toBeGreaterThan(goalBottom);
    expect(Math.min(...island.nodes.map((each) => each.y))).toBeGreaterThan(island.label!.y);
    expect(new Set(island.nodes.map((each) => each.x)).size).toBe(3);
    expect(map.edges.some((edge) => edge.goalId === island.id)).toBe(false);
  });

  it("names a shared goal's other departments on its card, with room for the line", () => {
    const { goals } = officeWorkFixture();
    const map = layoutProjectMap(mapFrames(goals, DEPARTMENTS, null), OPTIONS);
    const spring = node(map, "spring", "spring")!, space = node(map, "space", "space")!;
    expect(spring.kind === "goal" && spring.alsoIn).toEqual(["Game development"]);
    expect(space.kind === "goal" && space.alsoIn).toEqual([]);
    expect(spring.below).toBeGreaterThan(0);
  });

  it("marks the chain from the goal down to its stuck card only while asked, and leaves the goal's own links alone", () => {
    const { goals } = officeWorkFixture();
    const plain = layout(goals);
    expect(plain.edges.filter((edge) => edge.kind === "blocking")).toEqual([]);
    expect(nodesOf(plain).some((each) => (each.kind === "goal" || each.kind === "task") && each.blocking)).toBe(false);
    const shown = layout(goals, { showBlocking: true });
    expectSound(shown);
    expect(links(shown).filter(([, , kind]) => kind === "blocking")).toEqual([["space", "sound", "blocking"]]);
    const goalCard = node(shown, "space", "space")!, sound = node(shown, "sound", "space")!;
    expect(goalCard.kind === "goal" && [goalCard.blocked, goalCard.blocking, goalCard.stuck?.id]).toEqual([true, "chain", "sound"]);
    expect(sound.kind === "task" && sound.blocking).toBe("stuck");
    expect(sound.below).toBeGreaterThan(node(plain, "sound", "space")!.below);
    expect(shown.edges.map(({ id }) => id)).toEqual(plain.edges.map(({ id }) => id));
  });

  it("marks a goal stuck on its own lead, and ignores a chain through cards that aren't drawn", () => {
    const own = layout([one([lead(), task("a")], { blocking: ["g"] })], { showBlocking: true });
    const card = node(own, "g")!;
    expect(card.kind === "goal" && [card.blocked, card.blocking, card.stuck?.id]).toEqual([true, "stuck", "g"]);
    const gone = layout([one([lead(), task("a")], { blocking: ["g", "missing"] })], { showBlocking: true });
    expect(links(gone).filter(([, , kind]) => kind === "blocking")).toEqual([]);
  });

  it("is empty without goals", () => {
    expect(layout([])).toEqual({ width: 0, height: 0, frames: [], edges: [] });
  });
});
