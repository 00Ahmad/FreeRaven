// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { Message } from "@/state/store";
import { PlanCard } from "./PlanCard";

const said = (id: string, at: number): Message => ({ id, role: "bot", kind: "text", text: "On it", at });
const planned = (input: string, at = 2_000, name = "TodoWrite"): Message =>
  ({ id: `plan-${at}`, role: "bot", kind: "activity", at, tool: { name, input, ok: true } });

let host: HTMLDivElement;
let view: Root;

beforeEach(() => {
  setLocale("en");
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  view = createRoot(host);
});

afterEach(() => {
  flushSync(() => view.unmount());
  document.body.replaceChildren();
});

const render = (messages: Message[], extra: { title?: string; busy?: boolean; threadId?: string } = {}) =>
  flushSync(() => view.render(createElement(PlanCard, { threadId: extra.threadId ?? "t1", title: extra.title, messages, busy: extra.busy ?? true })));
const card = () => host.querySelector<HTMLElement>("[data-plan-card]");
const toggle = () => card()!.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
const list = () => card()!.querySelector<HTMLOListElement>("ol")!;
const steps = () => Array.from(list().querySelectorAll("li")).map((item) => [item.getAttribute("data-plan-step"), item.textContent]);

describe("the plan card", () => {
  it("shows the latest plan as a checklist under the conversation's title", () => {
    render([said("a", 1_000), planned("- [x] Make the plan\n- [~] Draft the About page\n- [ ] Build the form")], { title: "Relaunch the website" });
    expect(toggle().textContent).toBe("Plan · Relaunch the website1 of 3 done");
    expect(card()!.querySelector("section")!.getAttribute("aria-label")).toBe("Plan · Relaunch the website");
    expect(steps()).toEqual([
      ["done", "Done, Make the plan"],
      ["doing", "In progress, Draft the About page"],
      ["todo", "To do, Build the form"],
    ]);
    expect(list().querySelector("[aria-current=step]")!.textContent).toContain("Draft the About page");
    expect(card()!.querySelector("[data-plan-ring]")!.getAttribute("data-plan-ring")).toBe("33");
  });

  it("is called Plan when the conversation has no title", () => {
    render([planned("- [ ] Read")], { title: "  " });
    expect(toggle().textContent).toBe("Plan0 of 1 done");
  });

  it("shows nothing without a plan, or once the latest plan is empty", () => {
    render([said("a", 1_000)]);
    expect(card()).toBeNull();
    render([planned("- [~] Read", 1_000), planned(JSON.stringify({ todos: [] }), 2_000)]);
    expect(card()).toBeNull();
  });

  it("follows a later plan", () => {
    render([planned("- [~] Read\n- [ ] Write", 1_000), said("a", 1_500), planned("- [x] Read\n- [~] Write", 2_000, "update_plan")]);
    expect(toggle().textContent).toBe("Plan1 of 2 done");
  });

  it("folds to one line, and stays folded in this conversation only", () => {
    const messages = [planned("- [~] Read")];
    render(messages);
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(toggle().getAttribute("aria-controls")).toBe(list().id);
    flushSync(() => toggle().click());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(list().hidden).toBe(true);
    render(messages, { threadId: "t2" });
    expect(list().hidden).toBe(false);
    render(messages, { threadId: "t1" });
    expect(list().hidden).toBe(true);
  });

  it("stays when every step is done, folded once the bot rests, unless the person unfolded it", () => {
    const messages = [planned("- [x] Read\n- [x] Write")];
    render(messages, { busy: true });
    expect(list().hidden).toBe(false);
    render(messages, { busy: false });
    expect(toggle().textContent).toBe("Plan2 of 2 done");
    expect(list().hidden).toBe(true);
    flushSync(() => toggle().click());
    expect(list().hidden).toBe(false);
  });
});
