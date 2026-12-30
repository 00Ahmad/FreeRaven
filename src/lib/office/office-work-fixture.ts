import type { OfficeGoal, OfficePlan, OfficeRowState, OfficeWorkRow, OfficeWorkView } from "../../../shared/office-work";
import { OFFICE_ROW_STATES } from "../../../shared/office-work";

export const NOW = 1_800_000_000_000;
const MIN = 60_000;

export const plan = (done: number, ...steps: string[]): OfficePlan => ({
  steps: steps.map((text, index) => ({ text, state: index < done ? "done" : index === done ? "doing" : "todo" })), done, total: steps.length,
});

export const row = (id: string, patch: Partial<OfficeWorkRow> = {}): OfficeWorkRow => {
  const botId = patch.botId ?? id;
  return {
    id, botId, botName: botId[0]!.toUpperCase() + botId.slice(1), threadId: `t-${id}`, task: id, state: "working", department: "Game development",
    startedAt: NOW - 30 * MIN, lastActivityAt: NOW - 20_000, revisions: 0, ...patch,
  };
};

export function goal(id: string, title: string, rows: OfficeWorkRow[], patch: Partial<OfficeGoal> = {}): OfficeGoal {
  const lead = rows[0]!;
  const counts = Object.fromEntries(OFFICE_ROW_STATES.map((state) => [state, rows.filter((each) => each.state === state).length])) as Record<OfficeRowState, number>;
  return {
    id, title, lead: { botId: lead.botId, name: lead.botName }, threadId: lead.threadId, startedAt: NOW - 60 * MIN, state: "working",
    counts, rows, hidden: 0, departments: [...new Set(rows.map((each) => each.department ?? ""))], ...patch,
  };
}

const handed = (by: string, parentId: string) => ({ parentId, handedBy: { botId: by, name: by[0]!.toUpperCase() + by.slice(1) } });

/** Two departments with goals of their own, one goal they share, a quiet bot, a failure that was sent again, a question
 * the first goal is stuck on, an approval, rows nobody here may open and a finished single task. */
export function officeWorkFixture(): OfficeWorkView {
  const game = goal("space", "Build Space Runner", [
    row("space", { botId: "rex", task: "Build Space Runner", state: "waiting", threadId: "t-space", plan: plan(3, "Plan the game", "Draw the hero", "Build level 1", "Build level 2 and the sounds", "Test it", "Publish") }),
    row("level1", { botId: "builder", ...handed("rex", "space"), task: "Build level 1", state: "done", finishedAt: NOW - 25 * MIN, result: "Level 1 plays from start to finish.", files: ["levels/one.json"] }),
    row("level2", { botId: "builder", ...handed("rex", "space"), task: "Build level 2", scope: "Build level 2.\nTen platforms, three enemies.", doneWhen: "It can be finished in two minutes.", plan: plan(2, "Lay out the platforms", "Place the coins", "Adding enemies", "Balance it"), revisions: 1, files: ["levels/two.json", "enemies.ts"] }),
    row("sound", { botId: "audio", ...handed("rex", "space"), task: "Make the jump sound", state: "needs-you", stateSince: NOW - 25 * MIN, question: "Is the shorter sound OK?", plan: plan(2, "Record", "Trim", "Export"), ask: { kind: "question", threadId: "t-sound", requestId: "ask-sound", text: "Is the shorter sound OK?", options: ["Yes", "No"], typed: true } }),
    row("test", { botId: "tester", ...handed("rex", "space"), task: "Test both levels", state: "waiting", startedAt: undefined, plan: plan(0, "Play level 1", "Play level 2", "Report"), needs: ["level2", "sound"] }),
  ], { state: "needs-you", plan: plan(3, "Plan the game", "Draw the hero", "Build level 1", "Build level 2 and the sounds", "Test it", "Publish"), hidden: 1, blocking: ["space", "sound"] });
  const bugs = goal("bugs", "Fix bugs in Puzzle Island", [
    row("bugs", { botId: "rex", task: "Fix bugs in Puzzle Island", state: "waiting", threadId: "t-bugs" }),
    row("saves-1", { botId: "coder", ...handed("rex", "bugs"), threadId: "t-saves", task: "Fix the lost saves", state: "failed", finishedAt: NOW - 20 * MIN, result: "The build broke.", replacedBy: "saves-2" }),
    row("saves-2", { botId: "coder", ...handed("rex", "bugs"), threadId: "t-saves", task: "Fix the lost saves", plan: plan(1, "Find the cause", "Fixing the save file", "Check it"), revisions: 1, lastActivityAt: NOW - 12 * MIN }),
  ]);
  const campaign = goal("spring", "Spring campaign", [
    row("spring", { botId: "maya", department: "Marketing", task: "Spring campaign", state: "waiting", threadId: "t-spring" }),
    row("banner", { botId: "designer", department: "Marketing", ...handed("maya", "spring"), task: "Draw the banner", state: "failed", finishedAt: NOW - 5 * MIN, result: "The image tool gave an error." }),
    row("post", { botId: "planner", department: "Marketing", ...handed("maya", "spring"), task: "Schedule the posts", state: "needs-you", ask: { kind: "approval", threadId: "t-post", requestId: "ask-post", text: "Use the calendar", tool: "calendar" } }),
    row("art", { botId: "builder", ...handed("maya", "spring"), task: "Send three screenshots", state: "stopped", finishedAt: NOW - 8 * MIN }),
  ], { state: "needs-you" });
  return {
    now: NOW, goals: [game, bugs, campaign],
    singles: [row("alone", { botId: "analyst", department: "Marketing", task: "Count last week's visitors", state: "done", finishedAt: NOW - 90 * MIN, result: "4,210 visitors." })],
    moreGoals: 2,
  };
}
