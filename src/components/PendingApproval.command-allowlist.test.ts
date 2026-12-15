import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, Message } from "@/state/store";

const fixture = vi.hoisted(() => ({ admin: true as boolean | null, dispatch: vi.fn() }));
vi.mock("@/state/store", async (original) => ({
  ...await original<typeof import("@/state/store")>(),
  useStore: () => ({ dispatch: fixture.dispatch }),
}));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => fixture.admin }));

import { AskMoreMenu, type AskMoreItem } from "./AskMoreMenu";
import { pendingApprovals, PendingApprovalActions, PendingApprovalPanel } from "./PendingApproval";

const commandAllowlist = { command: "git status --short", cwd: "/work/project", providerInstanceId: "claude" };
const bot = { id: "bot-1", name: "Scout" } as Bot;
function message(extra: Partial<NonNullable<Message["card"]>> = {}): Message {
  return {
    id: "approval-1", at: 1, role: "bot", kind: "options",
    card: { title: "Approval needed", subtitle: commandAllowlist.command, options: ["Allow", "Deny"],
      tool: "Bash", requestId: "request-1", allowSession: true, commandAllowlist, ...extra },
  };
}
type Node = ReactElement<{ children?: ReactNode; onClick?: () => void; "aria-label"?: string }>;
function nodes(value: ReactNode): Node[] {
  if (!isValidElement(value)) return [];
  const node = value as Node;
  return [node, ...Children.toArray(node.props.children).flatMap(nodes)];
}
const moreItems = (tree: ReactNode): AskMoreItem[] =>
  (nodes(tree).find((node) => node.type === AskMoreMenu)?.props as { items?: AskMoreItem[] } | undefined)?.items ?? [];
function view(extra: Partial<NonNullable<Message["card"]>> = {}) {
  const pending = pendingApprovals([message(extra)])[0]!;
  const tree = PendingApprovalActions({ pending, bot, threadId: "thread-1", onCancelTurn: vi.fn() });
  const html = renderToStaticMarkup(tree);
  const more = moreItems(tree);
  const offered = [html, ...more.map((item) => [item.label, item.ariaLabel ?? "", item.title ?? ""].join("\n"))].join("\n");
  return { html, offered, more, buttons: nodes(tree).filter((node) => node.type === "button") };
}
const moreItem = (result: { more: AskMoreItem[] }, name: string) => result.more.find((item) => (item.ariaLabel ?? item.label) === name)!;

beforeEach(() => { fixture.admin = true; fixture.dispatch.mockReset(); });

describe("remembering exact command approvals", () => {
  it("shows the complete command being remembered even when the provider summary was truncated", () => {
    const fullCommand = `git diff ${"path/to/another-file ".repeat(30)}-- final-file.txt`;
    const summary = fullCommand.slice(0, 200) + "…";
    const pending = pendingApprovals([message({ subtitle: summary, commandAllowlist: { ...commandAllowlist, command: fullCommand } })])[0]!;
    const html = renderToStaticMarkup(createElement(PendingApprovalPanel, { pending, count: 1, index: 0 }));
    expect(html).toContain(fullCommand);
    expect(html).toContain("-- final-file.txt");
    expect(html).not.toContain(summary);
  });

  it("keeps the provider summary when there is no exact command to remember", () => {
    const summary = "Review the proposed file changes.";
    const pending = pendingApprovals([message({ subtitle: summary, commandAllowlist: undefined })])[0]!;
    expect(renderToStaticMarkup(createElement(PendingApprovalPanel, { pending, count: 1, index: 0 }))).toContain(summary);
  });

  it("forwards eligibility supplied by the server without deriving a grant from the tool label", () => {
    expect(pendingApprovals([message()])[0]?.commandAllowlist).toEqual(commandAllowlist);
    expect(pendingApprovals([message({ commandAllowlist: undefined })])[0]?.commandAllowlist).toBeUndefined();
    expect(view({ commandAllowlist: undefined }).offered).not.toContain("Always allow this command");
  });

  it("answers and remembers in one action without a separate preference update", () => {
    const result = view();
    expect(result.offered).toContain("Always allow this command");
    expect(result.offered).toContain("/work/project");
    expect(result.offered).not.toContain("Allow for this session");
    moreItem(result, "Always allow this command").onSelect();
    expect(fixture.dispatch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: "decideRequest", threadId: "thread-1", requestId: "request-1", behavior: "allow", rememberCommand: true,
      alwaysAllow: undefined, always: undefined,
    }));
  });

  it("keeps Allow once and Deny from saving a grant", () => {
    for (const [label, behavior] of [["Allow once", "allow"], ["Deny", "deny"]]) {
      fixture.dispatch.mockClear();
      view().buttons.find((button) => button.props.children === label)!.props.onClick!();
      expect(fixture.dispatch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        behavior, rememberCommand: undefined, alwaysAllow: undefined, always: undefined,
      }));
    }
  });

  it.each([false, null])("keeps bot-wide grants unavailable without owner/admin authority (%s)", (admin) => {
    fixture.admin = admin;
    const result = view();
    expect(result.offered).not.toContain("Always allow this command");
    expect(result.offered).toContain("Allow for this session");
    expect(result.html).toContain("Allow once");
  });

  it("preserves session approval for requests without an exact command", () => {
    moreItem(view({ commandAllowlist: undefined }), "Allow for this session").onSelect();
    expect(fixture.dispatch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      behavior: "allow", always: true, rememberCommand: undefined,
    }));
  });

  it("says Always allow only when the grant is saved, and names the session when it lasts no longer than that", () => {
    const quiet = (extra: Parameters<typeof view>[0]) => view(extra).more.find((item) => item.label !== "Cancel turn")!;
    const saved = quiet({ commandAllowlist: undefined, allowKey: "provider-tool:claude:linear:list_issues:0123456789abcdef" });
    expect(saved.label).toBe("Always allow");
    const command = quiet({});
    expect(command.label).toBe("Always allow");
    expect(command.ariaLabel).toBe("Always allow this command");
    const session = view({ commandAllowlist: undefined });
    const item = quiet({ commandAllowlist: undefined });
    expect(item.label).toBe("Allow for this session");
    expect(item.ariaLabel).toBe("Allow for this session");
    expect(session.offered).not.toContain("Always allow");
    expect(session.offered).toContain("until the session ends");
    item.onSelect();
    expect(fixture.dispatch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ behavior: "allow", always: true, alwaysAllow: undefined, rememberCommand: undefined }));
  });

  it("keeps peer grants separate from provider command rules", () => {
    const result = view({ allowKey: "peer:teammate" });
    expect(result.offered).not.toContain("Always allow this command");
    moreItem(result, "Always allow").onSelect();
    expect(fixture.dispatch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      alwaysAllow: { botId: bot.id, key: "peer:teammate" }, always: undefined, rememberCommand: undefined,
    }));
  });

  it("never offers a routine card from before Triggers v2 for a decision at all", () => {
    const routine = message({ routineRequest: { version: 1, requestId: "request-1", botId: bot.id, threadId: "thread-1", createdAt: 1,
      operation: { action: "run_now", routineId: "routine-1", expectedUpdatedAt: 1 } } });
    expect(pendingApprovals([routine])).toEqual([]);
  });

  it("puts the decision on the same row, with the lasting allow and Cancel turn under More", () => {
    const pending = pendingApprovals([message()])[0]!;
    const actions = PendingApprovalActions({ pending, bot, threadId: "thread-1", onCancelTurn: vi.fn() });
    const html = renderToStaticMarkup(createElement(PendingApprovalPanel, {
      pending, count: 1, index: 0, botName: "Scout", actions,
    }));
    const details = html.indexOf('id="approval-details-');
    const row = html.slice(0, details);
    expect(row).toContain(">Deny</button>");
    expect(row).toContain(">Allow once</button>");
    expect(row).toMatch(/aria-haspopup="menu" aria-expanded="false" aria-label="More"[^>]*><span data-ask-more/);
    expect(row).not.toContain("Always allow");
    expect(row).not.toContain("Cancel turn");
    expect(moreItems(actions).map((item) => [item.label, item.ariaLabel])).toEqual([["Always allow", "Always allow this command"], ["Cancel turn", undefined]]);
  });

  it("never offers always allow on code or a real send", () => {
    for (const tool of ["COMPOSIO_PROXY_EXECUTE", "SLACK_SEND_MESSAGE"]) {
      const result = view({ tool, commandAllowlist: undefined, allowSession: undefined, allowKey: undefined,
        heldCode: "approval.held.outbound", outboundRequest: { tool, app: "Slack", calls: [{ app: "Slack", label: "Send" }] } });
      expect(result.html).toContain("Allow once");
      expect(result.offered).not.toContain("Always allow");
    }
  });

  it("keeps the answers flat and finger-sized: a neutral Deny, a quiet More and the one primary, a ring only for keyboard focus", () => {
    const { html } = view();
    const classes = [...html.matchAll(/<button[^>]*class="([^"]*)"/g)].map((match) => match[1]!);
    expect(classes).toHaveLength(3);
    for (const name of classes) {
      expect(name).not.toMatch(/(^|\s)(border|shadow|ring-\d)/);
      expect(name).toContain("focus-visible:ring-2");
      expect(name).toContain("min-h-9");
      expect(name).toContain("pointer-coarse:min-h-11");
      expect(name).toContain("text-[14px] font-medium");
    }
    const [deny, more, allow] = classes;
    expect(more).toContain("text-ink-secondary");
    expect(more).not.toMatch(/(^|\s)bg-/);
    expect(deny).toContain("bg-ink/[0.07]");
    expect(deny).not.toContain("danger");
    expect(allow).toContain("ui-button-primary");
  });

  it("shows the command whole, in a quiet mono block above the answers", () => {
    const pending = pendingApprovals([message()])[0]!;
    const html = renderToStaticMarkup(createElement(PendingApprovalPanel, { pending, count: 1, index: 0, botName: "Scout" }));
    const row = html.slice(0, html.indexOf('id="approval-details-'));
    expect(row).toContain("Scout wants to run a command");
    expect(row).toMatch(/<div dir="auto"[^>]*class="[^"]*font-mono[^"]*"[^>]*>git status --short<\/div>/);
    expect(row).not.toContain("<pre");
  });
});
