import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cardFoldChoice, cardFoldKey, setCardFolded } from "./card-fold";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    values,
  };
}

let local: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  local = memoryStorage();
  vi.stubGlobal("localStorage", local);
});

afterEach(() => vi.unstubAllGlobals());

describe("a chat card's fold, per conversation on this device", () => {
  it("has no choice until the person folds or unfolds it", () => {
    expect(cardFoldChoice("plan", "t1")).toBeUndefined();
  });

  it("remembers folded and unfolded apart for each card and conversation", () => {
    setCardFolded("plan", "t1", true);
    setCardFolded("helpers", "t1", false);
    expect(cardFoldChoice("plan", "t1")).toBe(true);
    expect(cardFoldChoice("helpers", "t1")).toBe(false);
    expect(cardFoldChoice("plan", "t2")).toBeUndefined();
    setCardFolded("plan", "t1", false);
    expect(cardFoldChoice("plan", "t1")).toBe(false);
    expect(JSON.parse(local.values.get(cardFoldKey("plan"))!)).toEqual([["t1", false]]);
  });

  it("reads what another window saved", () => {
    local.values.set(cardFoldKey("plan"), JSON.stringify([["t9", true], ["bad"], 3]));
    expect(cardFoldChoice("plan", "t9")).toBe(true);
  });

  it("keeps the newest 200 choices", () => {
    for (let i = 0; i < 205; i++) setCardFolded("helpers", `t${i}`, true);
    expect(cardFoldChoice("helpers", "t4")).toBeUndefined();
    expect(cardFoldChoice("helpers", "t5")).toBe(true);
    expect(cardFoldChoice("helpers", "t204")).toBe(true);
  });

  it("still works where storage is refused", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } });
    expect(cardFoldChoice("plan", "refused")).toBeUndefined();
    expect(() => setCardFolded("plan", "refused", true)).not.toThrow();
    expect(cardFoldChoice("plan", "refused")).toBe(true);
  });
});
