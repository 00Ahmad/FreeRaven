// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { View } from "@/lib/team-canvas";
import { Minimap } from "./Minimap";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root;
beforeEach(() => { setLocale("en"); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

function viewerAt(start: View) {
  let view = start;
  const listeners = new Set<() => void>();
  return {
    size: { width: 1000, height: 600 },
    current: () => view,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    move: vi.fn((next: View) => { view = next; listeners.forEach((listener) => listener()); }),
    settle: vi.fn(),
  };
}
const frames = [{ x: 24, y: 24, width: 1552, height: 952 }];
const items = [{ id: "rex", x: 100, y: 100, width: 236, height: 126, mark: "current" as const }, { id: "maya", x: 900, y: 600, width: 236, height: 126, mark: "dim" as const }];
const pointer = (type: string, clientX: number, clientY: number) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, clientX, clientY });

it("outlines the part on screen and moves there when pressed and dragged", () => {
  const viewer = viewerAt({ x: 0, y: 0, scale: 0.5 });
  act(() => root.render(createElement(Minimap, { viewer, frames, items })));
  const svg = host.querySelector("svg")!;
  expect(svg.getAttribute("width")).toBe("160");
  expect(svg.getAttribute("height")).toBe("100");
  const shown = host.querySelector("[data-minimap-view]")!;
  expect([shown.getAttribute("width"), shown.getAttribute("height")]).toEqual(["2000", "1200"]);
  expect(host.querySelector('[data-minimap-item="rex"]')!.getAttribute("data-find")).toBe("current");
  expect(host.querySelector('[data-minimap-item="maya"]')!.getAttribute("data-find")).toBe("dim");

  act(() => { svg.dispatchEvent(pointer("pointerdown", 80, 50)); });
  expect(viewer.move).toHaveBeenLastCalledWith({ x: 100, y: 50, scale: 0.5 }, { byHand: true, live: true });
  act(() => { svg.dispatchEvent(pointer("pointermove", 120, 50)); });
  expect(viewer.move).toHaveBeenLastCalledWith({ x: -100, y: 50, scale: 0.5 }, { byHand: true, live: true });
  expect(shown.getAttribute("x")).toBe("200");
  act(() => { svg.dispatchEvent(pointer("pointerup", 120, 50)); });
  expect(viewer.settle).toHaveBeenCalledOnce();
});

it("draws nothing before the map has a size or anything on it", () => {
  act(() => root.render(createElement(Minimap, { viewer: { ...viewerAt({ x: 0, y: 0, scale: 1 }), size: { width: 0, height: 0 } }, frames, items })));
  expect(host.querySelector("[data-map-minimap]")).toBeNull();
  act(() => root.render(createElement(Minimap, { viewer: viewerAt({ x: 0, y: 0, scale: 1 }), frames: [], items: [] })));
  expect(host.querySelector("[data-map-minimap]")).toBeNull();
});
