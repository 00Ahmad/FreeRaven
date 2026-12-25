import { describe, expect, it } from "vitest";

import type { Assignment } from "../runtime/types.ts";
import type { Message } from "../store.ts";
import { ASK_TEXT_MAX, officeAsk } from "./ask.ts";

const row = (patch: Partial<Assignment> = {}, groupId?: string) => ({
  status: "running", createdAt: 100, ...patch,
  assignee: { botId: "atlas", destination: { kind: groupId ? "room_thread" : "work_thread", threadId: "t-1", ...(groupId ? { groupId } : {}) } },
}) as Assignment;
const parked = (patch: Partial<Assignment> = {}, groupId?: string) => row({ status: "needs_input", question: "Which one?", ...patch }, groupId);

let next = 0;
const message = (patch: object): Message => ({ id: `m${++next}`, parentId: null, at: 200, role: "bot", kind: "text", ...patch }) as Message;
const question = (card: object = {}, patch: object = {}) =>
  message({ kind: "options", card: { title: "Your bot has a question", subtitle: "Which one?", options: ["A", "B"], requestId: "r1", requestType: "question", ...card }, ...patch });
const approval = (card: object = {}) => question({ title: "Approval needed", subtitle: "npm test", options: ["Allow", "Deny"], requestType: "permission", tool: "Bash", ...card });
const asked = (...questions: object[]) => question({ options: [], questionRequest: { version: 1, questions } });
const openAs = (why: string) => ({ kind: "open", threadId: "t-1", why });

describe("a question answered in one tap", () => {
  it("offers the card's choices word for word, and the person's own words unless the choices are the whole answer", () => {
    expect(officeAsk(row(), [question()])).toEqual({ kind: "question", threadId: "t-1", requestId: "r1", text: "Which one?", options: ["A", "B"], typed: true });
    expect(officeAsk(row(), [question({ fixedOptions: true })])).toMatchObject({ kind: "question", typed: false });
    expect(officeAsk(row(), [asked({ question: "Red?", options: [{ label: " Yes " }, { label: "No" }], custom: false })])).toMatchObject({ text: "Red?", options: [" Yes ", "No"], typed: false });
  });

  it("with no choices still settles its own card with the person's words", () => {
    expect(officeAsk(row(), [question({ options: [] })])).toMatchObject({ kind: "question", options: [], typed: true });
  });

  it.each([
    ["several questions", asked({ question: "One?", options: [{ label: "A" }] }, { question: "Two?", options: [{ label: "B" }] })],
    ["a choice of several", asked({ question: "Which?", multiSelect: true, options: [{ label: "A" }, { label: "B" }] })],
    ["a form that can be declined", question({ questionRequest: { version: 1, questions: [{ question: "Name?", options: [] }], declinable: true } })],
    ["one too long to show", question({ subtitle: "x".repeat(ASK_TEXT_MAX + 1) })],
    ["who may use a bot", question({ fixedOptions: true, accessRequest: { botId: "b", botName: "Bo", email: "a@example.test", name: "Al" } })],
  ])("is answered in its conversation when it is %s", (_what, card) => {
    expect(officeAsk(row(), [card])).toMatchObject(openAs("question"));
  });
});

describe("an allow or deny", () => {
  it("is offered for a plain approval, naming the tool", () => {
    expect(officeAsk(row(), [approval({ allowKey: "k", allowSession: true })])).toEqual({ kind: "approval", threadId: "t-1", requestId: "r1", text: "npm test", tool: "Bash" });
    expect(officeAsk(row(), [approval({ tool: "tool", title: "mcp__notes__add" })])).toMatchObject({ kind: "approval", tool: "mcp__notes__add" });
    expect(officeAsk(row(), [approval({ held: "The provider requires it.", heldCode: "approval.held.native" })])).toMatchObject({ kind: "approval" });
  });

  it.each([
    ["a learned skill", { skillRequest: {} }],
    ["a routine", { routineRequest: {} }],
    ["a team setup", { teamSetupRequest: {} }],
    ["the person's own computer", { yourComputer: { files: true } }],
    ["a computer to turn on", { computerAsk: {} }],
    ["a call on the local computer", { approvalScope: "local-computer" }],
    ["something from outside to save", { outsideWrite: { kind: "memory", action: "add" } }],
    ["something sent on their behalf", { outboundRequest: { tool: "GMAIL_SEND_EMAIL", app: "Gmail" } }],
    ["one with a warning beside it", { held: "This loosens the AI's own safety limits.", heldCode: "approval.held.sandbox" }],
    ["a kind of request it does not know", { newKind: {} }],
    ["more than can be shown", { subtitle: "x".repeat(ASK_TEXT_MAX + 1) }],
  ])("is given in its conversation for %s", (_what, card) => {
    expect(officeAsk(row(), [approval(card)])).toMatchObject(openAs("review"));
  });

  it("shows the whole command when the card's own line shortens it", () => {
    const command = (text: string) => approval({ subtitle: "npm test…", commandAllowlist: { command: text, cwd: "/work", providerInstanceId: "claude" } });
    expect(officeAsk(row(), [command("npm test && npm publish")])).toMatchObject({ kind: "approval", text: "npm test && npm publish" });
    expect(officeAsk(row(), [command("x".repeat(ASK_TEXT_MAX + 1))])).toMatchObject(openAs("review"));
  });

  it("ends with the turn that asked", () => {
    expect(officeAsk(parked({ question: undefined }), [approval()])).toBeUndefined();
  });
});

describe("what only the conversation can take", () => {
  const secret = message({ kind: "secret", secret: { target: "custom", label: "Mail password", description: "d", placeholder: "p", helpUrl: "", requestKey: "KEY-1" } });
  const signIn = message({ kind: "signin", signIn: { site: "example.test", status: "pending", url: "https://example.test/?token=abc", requestKey: "KEY-2" } });
  const connector = message({ kind: "connector", connector: { label: "Calendar", status: "required", resumeKey: "RESUME-1", description: "d", url: "https://connect.example.test/abc" } });

  it("is a password, a sign-in or an app to connect, with none of the card's keys or links", () => {
    expect(officeAsk(row(), [secret])).toEqual({ ...openAs("password"), text: "Mail password" });
    expect(officeAsk(row(), [signIn])).toEqual({ ...openAs("sign-in"), text: "example.test" });
    expect(officeAsk(row(), [connector])).toEqual({ ...openAs("connect"), text: "Calendar" });
  });

  it("is any card this reader may not settle", () => {
    expect(officeAsk(row(), [approval()], () => false)).toMatchObject(openAs("review"));
    expect(officeAsk(row(), [question()], (requestId) => requestId !== "r1")).toMatchObject(openAs("question"));
  });
});

describe("whose card it is", () => {
  it("is the newest one still open that was asked while on this row", () => {
    const before = question({ requestId: "before" }, { at: 50 });
    const path = [before, question({ requestId: "old" }), question({ requestId: "new" }), question({ requestId: "answered", answered: "answer" }), question({ requestId: "stopped", stopped: true })];
    expect(officeAsk(row(), path)).toMatchObject({ requestId: "new" });
    expect(officeAsk(row(), [before])).toBeUndefined();
  });

  it("is only one of the cards a parked row names, and never a reply to a line the system wrote", () => {
    const mine = question({ requestId: "mine" });
    const other = question({ requestId: "other" });
    expect(officeAsk(parked({ cards: [mine.id] }), [mine, other])).toMatchObject({ requestId: "mine" });
    expect(officeAsk(parked({ cards: ["settled"], question: "Waiting on the person: a key" }), [other])).toBeUndefined();
  });

  it("is this row's bot's own in a room", () => {
    const from = (botId: string) => ({ from: { botId, name: botId, color: "blue" } });
    expect(officeAsk(row({}, "g"), [question({}, from("atlas")), question({ requestId: "theirs" }, from("scout"))])).toMatchObject({ requestId: "r1" });
    expect(officeAsk(row({}, "g"), [question({}, from("scout"))])).toBeUndefined();
    expect(officeAsk(row({}, "g"), [question()])).toBeUndefined();
    expect(officeAsk(parked({}, "g"), [question({}, from("scout"))])).toEqual({ kind: "reply", threadId: "t-1", text: "Which one?" });
  });

  it("is never a copy of another conversation's", () => {
    expect(officeAsk(row(), [question({}, { inbox: { origin: { threadId: "t-hidden" } } })])).toBeUndefined();
  });

  it("is not one the person has already written past", () => {
    expect(officeAsk(row(), [question(), message({ role: "user", text: "Take A" })])).toBeUndefined();
  });
});

describe("a question asked in words", () => {
  it("is answered with a message", () => {
    expect(officeAsk(parked(), [message({ text: "NEEDS INPUT: Which one?" })])).toEqual({ kind: "reply", threadId: "t-1", text: "Which one?" });
    expect(officeAsk(row({ question: "Which one?" }), [])).toBeUndefined();
  });

  it("is not the person's when the bot that asked for the work decides it", () => {
    expect(officeAsk(parked({ decide: { default: "A" } }), [])).toBeUndefined();
  });

  it("carries no key", () => {
    const key = `sk-ant-api03-${"a1B2".repeat(20)}`;
    expect(JSON.stringify(officeAsk(parked({ question: `Is ${key} still right?` }), []))).not.toContain(key);
  });
});
