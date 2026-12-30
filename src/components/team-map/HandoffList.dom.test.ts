// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import type { TeamMapEdge } from "@/lib/team-map";
import type { Bot } from "@/state/store";

vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => true }));
vi.mock("@/state/store-ref", () => ({ useStoreRef: () => ({ dispatch: vi.fn(), state: () => ({}) }) }));
const { HANDOFFS_SHOWN, HandoffList } = await import("./HandoffList");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = Date.UTC(2026, 5, 15, 12), HOUR = 3_600_000;
const bots = Array.from({ length: 20 }, (_, index) => ({ id: `b${index}`, name: `Bot ${index}` }) as Bot);
let host: HTMLDivElement, root: Root;
beforeEach(() => { setLocale("en"); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const labels = () => [...host.querySelectorAll("[data-handoff-list] button:not([data-handoff-all]) > span:last-child")].map((each) => each.textContent);

it("labels live lines with their counts and past chats with when they last spoke", () => {
  const edges: TeamMapEdge[] = [
    { sourceBotId: "b0", targetBotId: "b1", state: "running", running: 1, queued: 3 },
    { sourceBotId: "b1", targetBotId: "b2", state: "connected", lastAt: NOW - 2 * HOUR },
    { sourceBotId: "b2", targetBotId: "b3", state: "connected", lastAt: Date.UTC(2026, 2, 3) },
  ];
  act(() => root.render(createElement(HandoffList, { edges, bots, now: NOW })));
  expect(labels()).toEqual(["Working · 3 waiting", "2 hours ago", "Mar 3"]);
  expect(host.querySelector("[data-handoff-all]")).toBeNull();
});

it("shows the first rows, all of them on request, and says how many older chats the server left out", () => {
  const edges: TeamMapEdge[] = bots.slice(1).map((bot, index) => ({ sourceBotId: "b0", targetBotId: bot.id, state: "connected", lastAt: NOW - index * HOUR }));
  act(() => root.render(createElement(HandoffList, { edges, bots, now: NOW, more: 7 })));
  expect(host.querySelector("summary")!.textContent).toBe(`Who hands work to whom · ${edges.length}`);
  expect(labels()).toHaveLength(HANDOFFS_SHOWN);
  const all = host.querySelector<HTMLButtonElement>("[data-handoff-all]")!;
  expect(all.textContent).toBe(`Show all ${edges.length}`);
  expect(host.querySelector("[data-handoff-more]")!.textContent).toBe("7 older chats not shown");
  act(() => all.click());
  expect(labels()).toHaveLength(edges.length);
  expect(all.getAttribute("aria-expanded")).toBe("true");
  expect(all.textContent).toBe("Show fewer");
});
