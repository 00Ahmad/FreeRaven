// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import { teamMapStatus } from "@/lib/team-map";
import type { Bot } from "@/state/store";

vi.mock("@/state/store-select", () => ({ useStoreDispatch: () => vi.fn() }));
vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => true }));
const { CardPulse } = await import("./CardPulse");
const { LiveStatus } = await import("./LiveStatus");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = Date.UTC(2026, 5, 15, 12), MINUTE = 60_000;
const bot = { id: "pix", name: "Pixel Artist", busy: true } as Bot;
let host: HTMLDivElement, root: Root;
beforeEach(() => { setLocale("en"); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const status = (props: Parameters<typeof LiveStatus>[0]) => act(() => root.render(createElement(LiveStatus, props)));
const pulse = (props: Parameters<typeof CardPulse>[0]) => act(() => root.render(createElement(CardPulse, props)));

it("says how long a bot has been working", () => {
  status({ bot, name: bot.name, status: teamMapStatus(bot), since: NOW - 4 * MINUTE - 5_000, now: NOW });
  expect(host.querySelector("[data-bot-status]")!.textContent).toBe("Working · 4 min");
  status({ bot, name: bot.name, status: teamMapStatus(bot), since: NOW - 20_000, now: NOW });
  expect(host.querySelector("[data-bot-status]")!.textContent, "under a minute it is just the state").toBe("Working");
});

it("shows when an idle bot was last active and how many runs failed", () => {
  pulse({ health: { botId: "pix", state: "idle", lastActiveAt: NOW - 10_000, failed: 1 }, now: NOW, lastActive: true });
  expect(host.querySelector("[data-card-last-active]")!.textContent).toBe("Last active now");
  const chip = host.querySelector("[data-card-failed]")!;
  expect(chip.textContent).toBe("1 failed run");
  expect(chip.className).toContain("ui-chip");
  pulse({ health: { botId: "pix", state: "working", lastActiveAt: NOW, failed: 3 }, now: NOW, lastActive: false });
  expect(host.querySelector("[data-card-last-active]")).toBeNull();
  expect(host.querySelector("[data-card-failed]")!.textContent).toBe("3 failed runs");
  pulse({ health: { botId: "pix", state: "idle", failed: 0 }, now: NOW, lastActive: true });
  expect(host.innerHTML).toBe("");
});

it("speaks the app language", () => {
  setLocale("pt-br");
  pulse({ health: { botId: "pix", state: "idle", failed: 2 }, now: NOW, lastActive: true });
  expect(host.querySelector("[data-card-failed]")!.textContent).toBe("2 execuções com falha");
});
