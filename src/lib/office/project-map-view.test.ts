import { describe, expect, it } from "vitest";

import type { MapFrame } from "./project-map-layout";
import { edgePath } from "./project-map-path";
import { fitMap, MAX_ZOOM, MIN_ZOOM, panForKey, reveal, zoomBy } from "./project-map-view";

const frame = (width: number, height: number): MapFrame => ({ key: "", name: "", goals: [], x: 0, y: 0, width, height });
const SIZE = { width: 1000, height: 658 };

describe("the project map's view", () => {
  it("fits the map in the middle, never larger than life, and starts at the top of one too big to fit", () => {
    expect(fitMap([frame(400, 200)], SIZE)).toEqual({ x: 300, y: 200, scale: 1 });
    expect(fitMap([frame(1840, 100)], SIZE).scale).toBe(0.5);
    expect(fitMap([frame(800, 9000)], SIZE)).toMatchObject({ scale: MIN_ZOOM, y: 20 });
  });
  it("zooms about a point and stops at both ends", () => {
    expect(zoomBy({ x: 0, y: 0, scale: 1 }, 1.2, { x: 100, y: 0 })).toEqual({ x: -20, y: 0, scale: 1.2 });
    expect(zoomBy({ x: 0, y: 0, scale: 1 }, 9, { x: 0, y: 0 }).scale).toBe(MAX_ZOOM);
    expect(zoomBy({ x: 0, y: 0, scale: 1 }, 0.01, { x: 0, y: 0 }).scale).toBe(MIN_ZOOM);
  });
  it("pans with the arrows only", () => {
    expect(panForKey("ArrowLeft")).toEqual({ x: 60, y: 0 });
    expect(panForKey("toString")).toBeUndefined();
  });
  it("moves just far enough to show a card, clear of a panel over the canvas", () => {
    const view = { x: 0, y: 0, scale: 1 }, card = { x: 700, y: 100, width: 196, height: 78 };
    expect(reveal(view, card, SIZE)).toBe(view);
    expect(reveal(view, card, SIZE, { left: 0, right: 360 })).toEqual({ x: -276, y: 0, scale: 1 });
    expect(reveal(view, { ...card, x: -50, y: 900 }, SIZE)).toEqual({ x: 70, y: -378, scale: 1 });
  });
  it("curves between columns and runs straight across one it passes", () => {
    expect(edgePath([{ x: 0, y: 0 }, { x: 72, y: 50 }])).toBe("M0 0 C36 0 36 50 72 50");
    expect(edgePath([{ x: 0, y: 0 }, { x: 72, y: 50 }, { x: 268, y: 50 }, { x: 340, y: 0 }])).toBe("M0 0 C36 0 36 50 72 50 L268 50 C304 50 304 0 340 0");
    expect(edgePath([])).toBe("");
  });
});
