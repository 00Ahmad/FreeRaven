// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { placeholderOfficeName, suggestedLocalName } from "@/lib/places";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("./cloud-buy/CloudMascotScene", () => ({ CloudMascotScene: () => null }));
const { NewLocalFromMenu, OwnServerLink, RailSheet } = await import("./PlaceAddSheet");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root | null = null, ask: (() => void) | null = null;
const create = vi.fn(async (_name: string, _color: unknown) => ({ outcome: "made" as const, id: "work" }));
beforeEach(() => {
  setLocale("en");
  vi.clearAllMocks();
  Object.assign(window, { ogb: { workspaces: { places: vi.fn(async () => ({ places: [], add: { cloud: false, link: false, address: false } })), onChanged: () => () => {},
    local: { create, edit: vi.fn(), remove: vi.fn() }, onNewLocal: (callback: () => void) => { ask = callback; return () => { ask = null; }; } } } });
  host = document.createElement("div"); document.body.append(host);
});
afterEach(async () => { await act(async () => root?.unmount()); root = null; host.remove(); document.body.innerHTML = ""; });

it("a new workspace's first names: Work, Personal, then Office 2, 3 and on, whichever no place has", () => {
  expect(suggestedLocalName([])).toBe("Work");
  expect(suggestedLocalName(["work"])).toBe("Personal");
  expect(suggestedLocalName(["Work", "Personal", "Office 2"])).toBe("Office 3");
});

it("a new office's placeholder: New office, then New office 2, 3 and on, whichever no place has", () => {
  expect(placeholderOfficeName([])).toBe("New office");
  expect(placeholderOfficeName(["new office"])).toBe("New office 2");
  expect(placeholderOfficeName(["New office", "New office 2"])).toBe("New office 3");
  expect(placeholderOfficeName([], 1)).toBe("New office 2");
});

it("the Server menu's New workspace on this computer makes the office at once with a placeholder name: no name form, the wizard asks once", async () => {
  root = createRoot(host);
  await act(async () => { root!.render(createElement(NewLocalFromMenu)); });
  expect(document.querySelector("[data-place-add-sheet]")).toBeNull();
  await act(async () => { ask!(); for (let i = 0; i < 6; i++) await Promise.resolve(); });
  expect(document.querySelector("[data-local-name]"), "no name or colour form").toBeNull();
  expect(create.mock.calls).toEqual([["New office", null]]);
  expect(document.querySelector("[data-place-add-sheet]"), "made: main opens it, and the wizard follows").toBeNull();
});

it("a taken placeholder name is retried with the next one", async () => {
  create.mockResolvedValueOnce({ outcome: "taken" as never, id: "" } as never);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(NewLocalFromMenu)); });
  await act(async () => { ask!(); for (let i = 0; i < 8; i++) await Promise.resolve(); });
  expect(create.mock.calls.map((call) => call[0])).toEqual(["New office", "New office 2"]);
});

it("a parent re-render with a new onClose keeps focus inside the sheet instead of handing it back to the opener", async () => {
  const opener = document.createElement("button"); document.body.append(opener); opener.focus();
  const sheet = (onClose: () => void) => createElement(RailSheet, { focusKey: "server", onClose, children: [createElement("button", { key: "a" }, "A"), createElement("button", { key: "b", "data-second": "" }, "B")] });
  root = createRoot(host);
  await act(async () => { root!.render(sheet(() => {})); });
  const second = document.querySelector<HTMLButtonElement>("[data-second]")!;
  second.focus();
  await act(async () => { root!.render(sheet(() => {})); });
  expect(document.activeElement).toBe(second);
  await act(async () => { root!.render(createElement("div")); });
  expect(document.activeElement, "closing still returns focus to the opener").toBe(opener);
});

it("OwnServerLink surfaces online non-mobile Tailscale peers and fills the address when clicked", async () => {
  const probe = vi.fn(async () => ({ outcome: "found" as const, label: "Work Mac", version: "0.1.180", transport: "https" as const }));
  const tailscalePeers = vi.fn(async () => ({
    tailnet: { name: "ada.ts.net", magicDnsSuffix: "tail1234.ts.net" },
    peers: [
      { id: "p1", hostName: "work-mac", dnsName: "work-mac.tail1234.ts.net", tailnet: "tail1234.ts.net", addresses: ["100.64.0.2"], os: "macos", online: true, active: true },
      { id: "p2", hostName: "iphone", dnsName: "iphone.tail1234.ts.net", tailnet: "tail1234.ts.net", addresses: ["100.64.0.3"], os: "ios", online: true, active: false },
      { id: "p3", hostName: "asleep-pc", dnsName: "asleep-pc.tail1234.ts.net", tailnet: "tail1234.ts.net", addresses: ["100.64.0.4"], os: "windows", online: false, active: false },
    ],
  }));
  Object.assign(window, { ogb: { workspaces: { probe, tailscalePeers, add: vi.fn(async () => ({ outcome: "connected" as const })) } } });
  root = createRoot(host);
  await act(async () => { root!.render(createElement(OwnServerLink, { onBack: null, onConnected: () => {} })); for (let i = 0; i < 4; i++) await Promise.resolve(); });
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-tailscale-peer]")];
  expect(buttons.map((b) => b.textContent)).toEqual(["Work Mac"]);
  await act(async () => { buttons[0]!.click(); });
  const input = document.querySelector<HTMLInputElement>("[data-own-server-link]")!;
  expect(input.value).toBe("work-mac.tail1234.ts.net");
});
