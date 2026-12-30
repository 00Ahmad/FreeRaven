import { describe, expect, it } from "vitest";

import { centredOn, clampScale, CULL_FROM, detailAt, drawnIds, keyAction, MAX_SCALE, minimapLayout, MIN_SCALE, needsDrawing, pinchView, revealBy, shownRect, wheelView, type Box } from "./map-viewport";

const home = { x: 0, y: 0, scale: 1 };
const screen = { width: 1000, height: 800 };
const at = { x: 0, y: 0 };

describe("zoom limits and detail", () => {
  it("keeps the scale between 15% and 150%", () => {
    expect(clampScale(0.01)).toBe(MIN_SCALE);
    expect(clampScale(9)).toBe(MAX_SCALE);
    expect(clampScale(0.7)).toBe(0.7);
  });

  it("draws simple cards below 60%", () => {
    expect(detailAt(0.59)).toBe("simple");
    expect(detailAt(0.6)).toBe("full");
  });
});

describe("keys", () => {
  it("pans with the arrows, zooms with + = and -, fits with 0 and ignores the rest", () => {
    expect(keyAction("ArrowRight")).toEqual({ pan: { x: -60, y: 0 } });
    expect(keyAction("ArrowUp")).toEqual({ pan: { x: 0, y: 60 } });
    expect(keyAction("+")).toEqual({ zoom: 1.2 });
    expect(keyAction("=")).toEqual({ zoom: 1.2 });
    expect(keyAction("-")).toEqual({ zoom: 1 / 1.2 });
    expect(keyAction("0")).toEqual({ fit: true });
    expect(keyAction("a")).toBeUndefined();
    expect(keyAction("toString")).toBeUndefined();
  });
});

describe("wheel", () => {
  it("pans by pixels, lines or pages", () => {
    expect(wheelView(home, { deltaX: 10, deltaY: 20, deltaMode: 0, zoom: false, at }, 800)).toEqual({ x: -10, y: -20, scale: 1 });
    expect(wheelView(home, { deltaX: 0, deltaY: 2, deltaMode: 1, zoom: false, at }, 800)).toEqual({ x: 0, y: -32, scale: 1 });
    expect(wheelView(home, { deltaX: 0, deltaY: 1, deltaMode: 2, zoom: false, at }, 800)).toEqual({ x: 0, y: -800, scale: 1 });
  });

  it("zooms about the pointer when it is a pinch on a trackpad", () => {
    const zoomed = wheelView(home, { deltaX: 0, deltaY: -50, deltaMode: 0, zoom: true, at: { x: 100, y: 100 } }, 800);
    expect(zoomed.scale).toBeCloseTo(Math.exp(0.3));
    expect((100 - zoomed.x) / zoomed.scale).toBeCloseTo(100);
    expect(wheelView(home, { deltaX: 0, deltaY: 5000, deltaMode: 0, zoom: true, at }, 800).scale).toBe(MIN_SCALE);
  });
});

describe("pinch", () => {
  it("scales by how far the fingers spread and follows their middle", () => {
    const next = pinchView(home, { a: { x: 400, y: 400 }, b: { x: 500, y: 400 } }, { a: { x: 400, y: 500 }, b: { x: 520, y: 500 } });
    expect(next.scale).toBeCloseTo(1.2);
    expect((460 - next.x) / next.scale).toBeCloseTo(450);
    expect((500 - next.y) / next.scale).toBeCloseTo(400);
  });

  it("does not divide by zero when both fingers land on one spot", () => {
    const next = pinchView(home, { a: { x: 10, y: 10 }, b: { x: 10, y: 10 } }, { a: { x: 0, y: 10 }, b: { x: 20, y: 10 } });
    expect(Number.isFinite(next.scale)).toBe(true);
    expect(next.scale).toBe(MAX_SCALE);
  });
});

describe("drawing only what is near the screen", () => {
  const cards = (count: number) => new Map<string, Box>(Array.from({ length: count }, (_, index) => [`c${index}`, { x: index * 300, y: 0, width: 236, height: 126 }]));

  it("draws every card below the culling size or before the map is measured", () => {
    expect(drawnIds(cards(CULL_FROM - 1), home, screen)).toBeNull();
    expect(drawnIds(cards(CULL_FROM), home, { width: 0, height: 0 })).toBeNull();
  });

  it("draws the cards within a screen of the view, plus the ones it must keep", () => {
    const drawn = drawnIds(cards(100), home, screen, new Set(["c99"]))!;
    expect([...drawn].sort()).toEqual(["c0", "c1", "c2", "c3", "c4", "c5", "c6", "c99"].sort());
  });

  it("asks for a new drawing once the view leaves the drawn area or crosses the simple scale", () => {
    expect(needsDrawing(home, { x: -900, y: 0, scale: 1 }, screen)).toBe(false);
    expect(needsDrawing(home, { x: -1100, y: 0, scale: 1 }, screen)).toBe(true);
    expect(needsDrawing(home, { x: 0, y: 0, scale: 0.55 }, screen)).toBe(true);
  });

  it("grows the shown area by whole screens", () => {
    expect(shownRect({ x: -100, y: -50, scale: 0.5 }, screen, 1)).toEqual({ x: -1800, y: -1500, width: 6000, height: 4800 });
  });
});

describe("revealing a focused card", () => {
  const room = { x: 16, y: 16, width: 600, height: 400 };

  it("moves nothing when the card is already in the room", () => {
    expect(revealBy({ x: 100, y: 100, width: 50, height: 50 }, room)).toEqual({ x: 0, y: 0 });
  });

  it("brings a card in from any side", () => {
    expect(revealBy({ x: -40, y: 500, width: 50, height: 50 }, room)).toEqual({ x: 56, y: -134 });
    expect(revealBy({ x: 700, y: 0, width: 50, height: 50 }, room)).toEqual({ x: -134, y: 16 });
  });

  it("keeps the start of a card larger than the room in view", () => {
    expect(revealBy({ x: 300, y: 16, width: 900, height: 50 }, room)).toEqual({ x: -284, y: 0 });
  });
});

describe("the minimap", () => {
  it("fits every box, with a margin, into its room without stretching", () => {
    expect(minimapLayout([{ x: 24, y: 24, width: 400, height: 100 }, { x: 524, y: 124, width: 1000, height: 300 }], { width: 160, height: 120 }))
      .toEqual({ bounds: { x: 0, y: 0, width: 1548, height: 448 }, scale: 160 / 1548, width: 160, height: 46 });
    expect(minimapLayout([], { width: 160, height: 120 })).toBeNull();
  });

  it("puts the picked world point in the middle of the screen at the same zoom", () => {
    const view = centredOn({ x: 40, y: 10, scale: 0.5 }, { x: 600, y: 200 }, screen);
    expect(view).toEqual({ x: 200, y: 300, scale: 0.5 });
    const shown = shownRect(view, screen);
    expect(shown.x + shown.width / 2).toBe(600);
    expect(shown.y + shown.height / 2).toBe(200);
  });
});
