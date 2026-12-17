import { describe, expect, it } from "vitest";
import type { InstanceInfo } from "@/state/store";
import { searchProviders } from "./MoreWays";
import { moreProviders, offeredProviders, oneTap, providerConnected, settled } from "./ProviderTiles";

const make = (driverKind: string, extra: Record<string, unknown> = {}): InstanceInfo => ({
  instanceId: driverKind, driverKind, displayName: driverKind, models: { default: "", options: [] },
  snapshot: { state: "unavailable" }, ...extra,
} as unknown as InstanceInfo);

const missing = (driverKind: string, install: unknown, authentication?: unknown) => make(driverKind, { install, authentication });
const NPM = { server: { package: "x" } };

describe("which AIs get a tile", () => {
  it("offers one when the app can install it and sign it in", () => {
    expect(oneTap(missing("kimiAgent", NPM, { method: "device-code" }))).toBe(true);
    expect(oneTap(missing("antigravityAgent", { managed: { label: "Install", downloadBytes: 1 } }, { method: "callback-url" }))).toBe(true);
  });
  it("offers OpenCode, which needs no account once installed", () => {
    expect(oneTap(missing("opencodeGo", { server: { standalone: { version: "1", downloadBytes: 1 } } }))).toBe(true);
  });
  it("leaves an AI the app cannot install itself (Grok on Windows, Qwen) to More ways", () => {
    expect(oneTap(missing("grokAgent", { command: { darwin: "curl x | bash" } }, { method: "device-code" }))).toBe(false);
    expect(oneTap(missing("qwenAgent", { command: { linux: "curl x | bash" } }))).toBe(false);
  });
  it("leaves an AI with no sign-in of its own (a login typed in a terminal) to More ways", () => {
    expect(oneTap(missing("copilotAgent", NPM))).toBe(false);
  });
  it("keeps a signed-in AI as a connected tile whatever else", () => {
    const here = make("qwenAgent", { snapshot: { state: "available", authenticated: true } });
    expect(oneTap(here)).toBe(true);
    expect(providerConnected(here)).toBe(true);
  });
  it("counts OpenCode as connected once it is here, but not a signed-out account AI", () => {
    expect(providerConnected(make("opencodeGo", { snapshot: { state: "available" } }))).toBe(true);
    expect(providerConnected(make("kimiAgent", { snapshot: { state: "available", authenticated: false } }))).toBe(false);
  });
});

describe("tiles and More ways together", () => {
  const all = [
    missing("claudeAgent", NPM, { method: "paste-code" }), missing("grokAgent", { command: {} }, { method: "device-code" }),
    missing("kimiAgent", NPM, { method: "device-code" }), missing("qwenAgent", { command: {} }), missing("copilotAgent", NPM),
  ];
  it("shows only one-tap AIs as tiles, in order", () => {
    expect(offeredProviders(all).map((i) => i.driverKind)).toEqual(["claudeAgent", "kimiAgent"]);
  });
  it("lists the rest under More ways, never repeating a tile", () => {
    expect(moreProviders(all).map((i) => i.driverKind).sort()).toEqual(["copilotAgent", "grokAgent", "qwenAgent"]);
  });
  it("searches that list by name", () => {
    expect(searchProviders(moreProviders(all), "gro").map((i) => i.driverKind)).toEqual(["grokAgent"]);
    expect(searchProviders(moreProviders(all), "nothing")).toEqual([]);
  });
});

describe("when a freshly installed AI is ready to sign in", () => {
  const snap = (s: Record<string, unknown>, k = "kimiAgent") => make(k, { snapshot: s });
  it("waits while the app is found but its sign-in state is not known yet", () => {
    expect(settled(snap({ state: "available" }))).toBe(false);
    expect(settled(snap({ state: "available", authenticated: false, unverified: true }))).toBe(false);
    expect(settled(snap({ state: "unavailable", installing: true }))).toBe(false);
  });
  it("is ready once the sign-in state is known, and OpenCode needs none", () => {
    expect(settled(snap({ state: "available", authenticated: false }))).toBe(true);
    expect(settled(snap({ state: "available" }, "opencodeGo"))).toBe(true);
  });
});
