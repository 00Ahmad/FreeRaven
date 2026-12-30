import { expect, it } from "vitest";

import { checksWork, isQaBot, qaBotFor } from "./qa-bot.ts";

it("a role or a name that says QA or verification makes a QA bot", () => {
  expect(isQaBot({ name: "QA & Verification", title: "FreeRaven QA & Verification Engineer" })).toBe(true);
  expect(isQaBot({ name: "Quinn", title: "Verifier" })).toBe(true);
  expect(isQaBot({ name: "Checks", title: "Verification lead" })).toBe(true);
  expect(isQaBot({ name: "Rex", title: "qa" })).toBe(true);
  expect(isQaBot({ name: "Playtest & QA Engineer" })).toBe(true);
  expect(isQaBot({ name: "Aqua", title: "Squad lead" })).toBe(false);
  expect(isQaBot({ name: "Builder", title: "Server engineer" })).toBe(false);
  expect(isQaBot({ name: "Builder" })).toBe(false);
});

it("the department's QA bot is the first visible one there, never the bot being checked", () => {
  const bots = [
    { id: "dev", name: "Builder", section: "Dev" },
    { id: "gone", name: "Old QA", section: "Dev", hidden: true },
    { id: "qa", name: "QA", section: "Dev" },
    { id: "qa2", name: "Second QA", section: "Dev" },
    { id: "general-qa", name: "QA", title: "QA" },
  ];
  expect(qaBotFor(bots, "Dev")?.id).toBe("qa");
  expect(qaBotFor(bots, "Dev", "qa")?.id).toBe("qa2");
  expect(qaBotFor(bots, "")?.id).toBe("general-qa");
  expect(qaBotFor(bots, undefined)?.id).toBe("general-qa");
  expect(qaBotFor(bots, "Design")).toBe(undefined);
});

it("only a QA bot that can be handed work checks it: the department's first, or the next when the first built it", () => {
  const bots = [
    { id: "dev", name: "Builder", section: "Dev" },
    { id: "gone", name: "Old QA", section: "Dev", hidden: true },
    { id: "qa", name: "QA", section: "Dev" },
    { id: "qa2", name: "Second QA", section: "Dev" },
    { id: "qa3", name: "Third QA", section: "Dev" },
    { id: "general-qa", name: "QA", title: "QA" },
  ];
  expect(["dev", "gone", "qa", "qa2", "qa3", "general-qa"].filter((id) => checksWork(bots, bots.find((bot) => bot.id === id)!))).toEqual(["qa", "qa2", "general-qa"]);
  expect(checksWork(bots, { id: "elsewhere", section: "Dev" })).toBe(false);
});
