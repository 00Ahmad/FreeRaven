import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { planChecklist, todoChecklist } from "./drivers/plan-checklist.ts";
import { importThread } from "./message-db.ts";
import { latestPlan, planOfMessage } from "./office-work-plan.ts";
import type { Message } from "./store.ts";
import { toolDetailPreview } from "./tool-summary.ts";

const step = (id: string, at: number, name: string, input: string | undefined): Message =>
  ({ id, parentId: null, at, role: "bot", kind: "activity", tool: { name, ...(input === undefined ? {} : { input }) } }) as Message;
const reply = (id: string, at: number, text: string): Message => ({ id, parentId: null, at, role: "bot", kind: "text", text }) as Message;
const todos = (...states: string[]) => toolDetailPreview(todoChecklist("TodoWrite", { todos: states.map((status, i) => ({ content: `Step ${i + 1}`, status })) }))!;

describe("a plan in a conversation", () => {
  it("is a step whose detail is wholly a checklist, from Claude's to-dos, Codex's plan or an ACP plan line", () => {
    expect(planOfMessage(step("a", 1, "TodoWrite", todos("completed", "in_progress", "pending")))).toEqual({
      steps: [{ text: "Step 1", state: "done" }, { text: "Step 2", state: "doing" }, { text: "Step 3", state: "todo" }], done: 1, total: 3,
    });
    const codex = toolDetailPreview(planChecklist([{ step: "Run the build", status: "completed" }], "step"));
    expect(planOfMessage(step("b", 1, "update_plan", codex))).toMatchObject({ done: 1, total: 1 });
    expect(planOfMessage(step("c", 1, "Plan: 1 of 1 done", codex))).toMatchObject({ done: 1, total: 1 });
  });

  it("is not any other step or line", () => {
    expect(planOfMessage(step("a", 1, "Bash", "npm test"))).toBeUndefined();
    expect(planOfMessage(step("a", 1, "Bash", "- [x] a command that reads like one"))).toBeUndefined();
    expect(planOfMessage(step("a", 1, "TodoWrite", undefined))).toBeUndefined();
    expect(planOfMessage(reply("r", 1, "- [x] typed by a person"))).toBeUndefined();
  });

  it("is the newest plan written between two times, read from the conversation's stored rows", () => {
    const threadId = `plan-${randomUUID()}`;
    importThread(threadId, [
      step("p1", 100, "TodoWrite", todos("in_progress", "pending")),
      step("bash", 150, "Bash", "- [x] not a plan, a command"),
      reply("r1", 160, "- [x] a reply"),
      step("p2", 200, "TodoWrite", todos("completed", "in_progress")),
      step("p3", 400, "TodoWrite", todos("completed", "completed")),
    ], "p3");
    expect(latestPlan(threadId, 0)).toMatchObject({ done: 2, total: 2 });
    expect(latestPlan(threadId, 0, 300)).toMatchObject({ done: 1, total: 2 });
    expect(latestPlan(threadId, 0, 199)).toMatchObject({ done: 0, total: 2 });
    expect(latestPlan(threadId, 500)).toBeUndefined();
    expect(latestPlan(`plan-${randomUUID()}`, 0)).toBeUndefined();
  });

  it("is one bot's own when a room's conversation holds several bots' plans", () => {
    const threadId = `plan-${randomUUID()}`;
    const by = (botId: string, message: Message) => ({ ...message, from: { botId, name: botId, color: "blue" } }) as Message;
    importThread(threadId, [by("atlas", step("p1", 100, "TodoWrite", todos("pending"))), by("scout", step("p2", 200, "TodoWrite", todos("completed", "completed")))], "p2");
    expect(latestPlan(threadId, 0, undefined, "atlas")).toMatchObject({ done: 0, total: 1 });
    expect(latestPlan(threadId, 0, undefined, "scout")).toMatchObject({ done: 2, total: 2 });
    expect(latestPlan(threadId, 0, undefined, "writer")).toBeUndefined();
  });

  it("looks only at the conversation's newest rows", () => {
    const threadId = `plan-${randomUUID()}`;
    const chatter = Array.from({ length: 450 }, (_, i) => reply(`r${i}`, 200 + i, "talk"));
    importThread(threadId, [step("p1", 100, "TodoWrite", todos("pending")), ...chatter], "r449");
    expect(latestPlan(threadId, 0)).toBeUndefined();
  });
});
