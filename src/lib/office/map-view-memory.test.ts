// @vitest-environment happy-dom
import { beforeEach, expect, it } from "vitest";

import { MAP_VIEWS_KEY, mapViewKey, parseMapViews, rememberedView, rememberView } from "./map-view-memory";

beforeEach(() => localStorage.clear());

it("keeps a view per map and department, and forgets it on request", () => {
  rememberView(mapViewKey("team", "Marketing"), { x: 10, y: 20, scale: 0.5 });
  rememberView(mapViewKey("project", null), { x: -5, y: 0, scale: 1 });
  expect(rememberedView("team:Marketing")).toEqual({ x: 10, y: 20, scale: 0.5 });
  expect(rememberedView("project:*")).toEqual({ x: -5, y: 0, scale: 1 });
  expect(rememberedView("team:*")).toBeUndefined();
  rememberView("team:Marketing", null);
  expect(rememberedView("team:Marketing")).toBeUndefined();
  expect(Object.keys(JSON.parse(localStorage.getItem(MAP_VIEWS_KEY)!))).toEqual(["project:*"]);
});

it("keeps only the newest forty views", () => {
  for (let index = 0; index < 45; index += 1) rememberView(`team:${index}`, { x: index, y: 0, scale: 1 });
  rememberView("team:0", { x: 99, y: 0, scale: 1 });
  const kept = Object.keys(JSON.parse(localStorage.getItem(MAP_VIEWS_KEY)!));
  expect(kept).toHaveLength(40);
  expect(kept.at(-1)).toBe("team:0");
  expect(kept).not.toContain("team:5");
});

it("drops what it can't read and keeps the zoom in range", () => {
  expect(parseMapViews("not json")).toEqual({});
  expect(parseMapViews(JSON.stringify({ a: { x: 1, y: 2, scale: 40 }, b: { x: "1", y: 2, scale: 1 }, c: { x: 1, y: 2, scale: 0 }, d: null })))
    .toEqual({ a: { x: 1, y: 2, scale: 1.5 } });
});
