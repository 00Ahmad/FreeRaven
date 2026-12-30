// @vitest-environment happy-dom
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import { drawnIds, type Box } from "@/lib/map-viewport";
import { coveredSides, MapViewport, useMapDetail } from "./MapViewport";
import { useMapViewport } from "./use-map-viewport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root;
const seen = { renders: 0, fits: 0, pinches: 0, clicks: 0, busy: false };

function Card({ id, box }: { id: string; box: Box }) {
  return createElement("button", { type: "button", "data-card": id, "data-detail": useMapDetail(), onClick: () => { seen.clicks += 1; }, style: { position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height } }, id);
}

function TestMap({ boxes, bottomInset }: { boxes: ReadonlyMap<string, Box>; bottomInset?: number }) {
  seen.renders += 1;
  const viewer = useMapViewport({ x: 0, y: 0, scale: 1 });
  const drawn = drawnIds(boxes, viewer.view, viewer.size);
  return createElement(MapViewport, {
    viewer, label: "Map", fitLabel: "Fit map", bottomInset, "data-test-map": true, worldProps: { "data-test-world": true },
    onFit: () => { seen.fits += 1; viewer.move({ x: 0, y: 0, scale: 0.4 }, { byHand: false }); },
    onPinch: () => { seen.pinches += 1; }, busy: () => seen.busy,
    children: createElement(Fragment, null, [...boxes].map(([id, box]) => (drawn === null || drawn.has(id)) && createElement(Card, { key: id, id, box }))),
  });
}

const grid = (count: number): ReadonlyMap<string, Box> =>
  new Map(Array.from({ length: count }, (_, index) => [`c${index}`, { x: (index % 10) * 300, y: Math.floor(index / 10) * 200, width: 236, height: 126 }] as const));

beforeEach(() => {
  setLocale("en");
  Object.assign(seen, { renders: 0, fits: 0, pinches: 0, clicks: 0, busy: false });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 800));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const draw = (boxes = grid(4), bottomInset?: number) => act(async () => { root.render(createElement(TestMap, { boxes, bottomInset })); });
const region = () => host.querySelector<HTMLElement>("[data-test-map]")!;
const view = () => {
  const [x, y, scale] = host.querySelector<HTMLElement>("[data-test-world]")!.style.transform.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  return { x, y, scale };
};
const zoomShown = () => host.querySelector("[data-map-fit]")!.textContent;
const press = (label: string) => act(async () => { host.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click(); });
const key = (name: string, target: Element = region()) => act(async () => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
const pointer = (target: Element, type: string, x: number, y: number, id = 1, kind = "mouse") => act(async () => {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, isPrimary: id === 1, pointerType: kind, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y }));
});
const wheel = (init: WheelEventInit) => act(async () => {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  // happy-dom 21 builds WheelEvent on UIEvent, so it has no modifier keys or pointer position.
  Object.defineProperties(event, { ctrlKey: { value: !!init.ctrlKey }, clientX: { value: init.clientX ?? 0 }, clientY: { value: init.clientY ?? 0 } });
  region().dispatchEvent(event);
});

it("zooms with its buttons and keys about the middle, pans with the arrows, and fits with 0", async () => {
  await draw();
  expect(view()).toEqual({ x: 0, y: 0, scale: 1 });
  await press("Zoom in");
  expect(view()).toEqual({ x: -100, y: -80, scale: 1.2 });
  expect(zoomShown()).toBe("120%");
  await key("-");
  expect(view().scale).toBeCloseTo(1);
  await key("ArrowLeft");
  expect(view().x).toBeCloseTo(60);
  await key("0");
  expect(seen.fits).toBe(1);
  await press("Fit map");
  expect(seen.fits).toBe(2);
  expect(zoomShown()).toBe("40%");
});

it("leaves keys alone that a card or a text field already used", async () => {
  await draw();
  const card = host.querySelector("[data-card]")!;
  card.addEventListener("keydown", (event) => event.preventDefault());
  await key("ArrowLeft", card);
  expect(view().x).toBe(0);
  const field = document.createElement("input");
  host.querySelector("[data-test-world]")!.append(field);
  await key("+", field);
  expect(view().scale).toBe(1);
});

it("pans on a drag past a few pixels without drawing the map again, and the drag does not click the card", async () => {
  await draw();
  const card = host.querySelector("[data-card='c0']")!;
  region().setPointerCapture = vi.fn();
  const renders = seen.renders;
  await pointer(card, "pointerdown", 100, 100);
  await pointer(card, "pointermove", 103, 101);
  expect(view().x).toBe(0);
  await pointer(card, "pointermove", 160, 130);
  await pointer(card, "pointermove", 180, 140);
  expect(view()).toEqual({ x: 80, y: 40, scale: 1 });
  expect(seen.renders).toBe(renders);
  await act(async () => {
    card.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, isPrimary: true, clientX: 180, clientY: 140 }));
    (card as HTMLElement).click();
  });
  expect(seen.clicks).toBe(0);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  await act(async () => { (card as HTMLElement).click(); });
  expect(seen.clicks).toBe(1);
});

it("puts a dragged view back on Escape", async () => {
  await draw();
  region().setPointerCapture = vi.fn();
  await pointer(region(), "pointerdown", 100, 100);
  await pointer(region(), "pointermove", 200, 100);
  expect(view().x).toBe(100);
  await key("Escape");
  expect(view().x).toBe(0);
});

it("pinches with two fingers about their middle, no further than 150%, and stops what the first finger was dragging", async () => {
  await draw();
  await pointer(region(), "pointerdown", 400, 400, 1, "touch");
  await pointer(region(), "pointerdown", 600, 400, 2, "touch");
  expect(seen.pinches).toBe(1);
  await pointer(region(), "pointermove", 300, 400, 1, "touch");
  await pointer(region(), "pointermove", 700, 400, 2, "touch");
  expect(view()).toEqual({ x: -250, y: -200, scale: 1.5 });
  expect(zoomShown()).toBe("150%");
  await pointer(region(), "pointerup", 700, 400, 2, "touch");
  await pointer(region(), "pointermove", 200, 400, 1, "touch");
  expect(view().x).toBe(-250);
});

it("pans with the wheel, zooms at the pointer with Ctrl, and holds still while the map is busy", async () => {
  await draw();
  await wheel({ deltaY: 40 });
  expect(view().y).toBe(-40);
  await wheel({ deltaY: 3, deltaMode: 1 });
  expect(view().y).toBe(-88);
  await wheel({ deltaY: 100, ctrlKey: true, clientX: 0, clientY: 0 });
  expect(view().scale).toBeLessThan(1);
  seen.busy = true;
  const still = view();
  await wheel({ deltaY: 40 });
  expect(view()).toEqual(still);
});

it("zooms out to 15% and draws simple cards below 60%", async () => {
  await draw();
  expect(host.querySelector("[data-card]")!.getAttribute("data-detail")).toBe("full");
  for (let step = 0; step < 20; step += 1) await press("Zoom out");
  expect(zoomShown()).toBe("15%");
  expect(host.querySelector("[data-card]")!.getAttribute("data-detail")).toBe("simple");
  expect(host.querySelector("[data-test-world]")!.getAttribute("data-map-detail")).toBe("simple");
});

it("draws every card of a small map and only those near the screen of a big one, catching up after a long pan", async () => {
  await draw(grid(30));
  expect(host.querySelectorAll("[data-card]")).toHaveLength(30);
  await draw(grid(400));
  const near = host.querySelectorAll("[data-card]").length;
  expect(near).toBeGreaterThan(0);
  expect(near).toBeLessThan(400);
  expect(host.querySelector("[data-card='c399']")).toBeNull();
  for (let step = 0; step < 60; step += 1) await key("ArrowDown");
  await key("ArrowRight");
  expect(host.querySelector("[data-card='c0']")).toBeNull();
  expect(host.querySelector("[data-card='c180']")).not.toBeNull();
});

it("grows its zoom controls on touch screens", async () => {
  await draw();
  for (const button of host.querySelectorAll("[data-map-zoom] button")) expect(button.className).toMatch(/touch:(size|h)-11/);
});

it("lifts its zoom controls above whatever covers the bottom of the map", async () => {
  const bar = () => host.querySelector<HTMLElement>("[data-map-zoom]")!.parentElement!.parentElement!;
  await draw();
  expect(bar().style.bottom).toBe("16px");
  await draw(grid(4), 96);
  expect(bar().style.bottom).toBe("112px");
});

it("knows which side a details panel over the map covers, in either direction", () => {
  const map = document.createElement("div"), panel = document.createElement("aside");
  panel.setAttribute("data-task-panel", "");
  panel.style.position = "absolute";
  Object.defineProperty(panel, "offsetWidth", { value: 360 });
  document.body.append(map, panel);
  expect(coveredSides(map)).toEqual({ left: 0, right: 360 });
  map.style.direction = "rtl";
  expect(coveredSides(map)).toEqual({ left: 360, right: 0 });
});
