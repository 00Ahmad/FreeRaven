import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/code-studio", () => ({ openCodeStudio: vi.fn(), useCodeStudio: () => null }));

const { titleMenuItems } = await import("./ChatTitleMenu");

const row = (key: string) => ({ key, label: key, onSelect: () => {} });

describe("titleMenuItems", () => {
  it("is the conversation's rows alone when the header adds none", () => {
    const more = [row("find"), row("copy")];
    expect(titleMenuItems(more, [])).toBe(more);
  });

  it("puts the header's own rows first, divided from the conversation's", () => {
    const items = titleMenuItems([row("find"), row("copy")], [row("chat-activity"), row("code-studio")]);
    expect(items.map((item) => item.key)).toEqual(["chat-activity", "code-studio", "find", "copy"]);
    expect(items.map((item) => Boolean(item.separatorBefore))).toEqual([false, false, true, false]);
  });
});
