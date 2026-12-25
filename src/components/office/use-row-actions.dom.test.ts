// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { goal, row } from "@/lib/office/office-work-fixture";

import { BotEditorStore, initialState, type Action } from "@/state/store";
import { AnswerButtons } from "./AnswerButtons";

vi.mock("./office-context", () => ({ useOffice: () => ({ refresh: () => {} }) }));
const dispatched: Action[] = [];
const store = {
  state: initialState, dispatch: (action: Action) => { dispatched.push(action); },
  flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {},
};

let root: Root, host: HTMLElement;
beforeEach(() => { dispatched.length = 0; host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

it("gives Try again back, with the reason, when the request wasn't sent", () => {
  const failed = row("banner", { state: "failed", parentId: "lead" });
  const campaign = goal("lead", "Campaign", [row("lead", { state: "waiting" }), failed]);
  act(() => root.render(createElement(BotEditorStore, { value: store, children: createElement(AnswerButtons, { row: failed, goal: campaign }) })));
  const button = () => host.querySelector("button")!;
  act(() => button().click());
  expect(button().disabled).toBe(true);
  const sent = dispatched[0] as Extract<Action, { type: "send" }>;
  expect(sent).toMatchObject({ type: "send", threadId: campaign.rows[0]!.threadId });
  act(() => sent.onError!());
  expect(button().disabled).toBe(false);
  expect(host.querySelector("[role=alert]")?.textContent).toContain("wasn't sent");
});
