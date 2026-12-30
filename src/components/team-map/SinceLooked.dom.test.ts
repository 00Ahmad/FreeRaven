// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import { SinceLooked } from "./SinceLooked";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = Date.UTC(2026, 5, 15, 12), HOUR = 3_600_000;
let host: HTMLDivElement, root: Root;
beforeEach(() => { setLocale("en"); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function show(since: Parameters<typeof SinceLooked>[0]["since"], onShow = vi.fn(), onDismiss = vi.fn()) {
  act(() => root.render(createElement(SinceLooked, { since, now: NOW, onShow, onDismiss })));
  return { onShow, onDismiss };
}

it("says what finished, failed and needs the person since they last looked", () => {
  const { onShow, onDismiss } = show({ since: NOW - 2 * HOUR, finished: 5, failed: 1, needYou: 2 });
  const strip = host.querySelector<HTMLElement>("[data-since-looked]")!;
  expect(strip.getAttribute("aria-label")).toBe("Since you last looked");
  expect(strip.textContent).toBe("Since you last looked (2 hours ago)·5 finished·1 failed·2 need youShow");
  expect(host.querySelector("[data-since-failed]")!.className).toContain("text-danger");
  expect(host.querySelector("[data-since-need-you]")!.className).toContain("text-warning");
  act(() => host.querySelector<HTMLButtonElement>("[data-since-show]")!.click());
  act(() => host.querySelector<HTMLButtonElement>("[data-since-dismiss]")!.click());
  expect(onShow).toHaveBeenCalledOnce();
  expect(onDismiss).toHaveBeenCalledOnce();
});

it("leaves out what did not happen, and shows nothing when nothing did", () => {
  show({ since: NOW - HOUR, finished: 0, failed: 3, needYou: 0 });
  expect(host.querySelector("[data-since-finished]")).toBeNull();
  expect(host.querySelector("[data-since-failed]")!.textContent).toBe("3 failed");
  show({ since: NOW - HOUR, finished: 0, failed: 0, needYou: 0 });
  expect(host.querySelector("[data-since-looked]")).toBeNull();
  show(undefined);
  expect(host.innerHTML).toBe("");
});

it("speaks the app language", () => {
  setLocale("de");
  show({ since: NOW - HOUR, finished: 2, failed: 0, needYou: 1 });
  expect(host.querySelector("[data-since-looked]")!.getAttribute("aria-label")).toBe("Seit deinem letzten Blick");
  expect(host.querySelector("[data-since-need-you]")!.textContent).toBe("1 brauchen dich");
});
