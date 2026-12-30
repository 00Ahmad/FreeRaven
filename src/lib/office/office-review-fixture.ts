import type { OfficeWorkView, WorkReview } from "../../../shared/office-work";
import { goal, NOW, plan, row } from "./office-work-fixture";

const MIN = 60_000;
const QA = { botId: "qa", name: "QA & Verification" };
const handed = (by: string, parentId: string) => ({ parentId, handedBy: { botId: by, name: by[0]!.toUpperCase() + by.slice(1) } });
const sentBack: WorkReview = {
  state: "sent-back", by: QA, at: NOW - 15 * MIN, reason: "The save is lost when the game closes during a level.",
  checks: [{ text: "Saves survive a restart", state: "pass" }, { text: "Saves survive closing mid-level", state: "fail" }],
};
const approved = (at: number, by: WorkReview["by"] = QA): WorkReview => ({ state: "approved", by, at });

export function officeReviewFixture(): OfficeWorkView {
  const game = goal("space", "Build Space Runner", [
    row("space", { botId: "rex", task: "Build Space Runner", state: "waiting", threadId: "t-space" }),
    row("hero", { botId: "builder", ...handed("rex", "space"), task: "Draw the hero sprite", state: "waiting", startedAt: undefined, needs: ["level2"] }),
    row("level2", { botId: "builder", ...handed("rex", "space"), task: "Build level 2", plan: plan(2, "Lay out the platforms", "Place the coins", "Adding enemies", "Balance it") }),
    row("sound", { botId: "audio", ...handed("rex", "space"), task: "Make the jump sound", state: "needs-you", question: "Is the shorter sound OK?", ask: { kind: "question", threadId: "t-sound", requestId: "ask-sound", text: "Is the shorter sound OK?", options: ["Yes", "No"], typed: true } }),
    row("saves-1", { botId: "coder", ...handed("rex", "space"), threadId: "t-saves", task: "Keep the saves", state: "done", startedAt: NOW - 50 * MIN, finishedAt: NOW - 20 * MIN, result: "Saves are written on every checkpoint.", review: sentBack, replacedBy: "saves-2" }),
    row("saves-2", { botId: "coder", ...handed("rex", "space"), threadId: "t-saves", task: "Keep the saves", startedAt: NOW - 14 * MIN, plan: plan(1, "Find the cause", "Write the save on close", "Check it"), revisions: 1, review: sentBack }),
    row("menu", { botId: "builder", ...handed("rex", "space"), task: "Build the pause menu", state: "done", finishedAt: NOW - 4 * MIN, review: { state: "waiting", by: QA, at: NOW - 4 * MIN } }),
    row("level1", {
      botId: "builder", ...handed("rex", "space"), task: "Build level 1", state: "done", startedAt: NOW - 45 * MIN, finishedAt: NOW - 12 * MIN, doneWhen: "It can be finished in two minutes.",
      result: "Level 1 plays from start to finish.", files: ["levels/one.json", "levels/one.png"],
      review: { state: "checking", by: QA, at: NOW - 9 * MIN, checks: [
        { text: "It opens without errors", state: "pass" }, { text: "Every platform can be reached", state: "pass" }, { text: "It ends at the flag", state: "fail" },
        { text: "It takes under two minutes", state: "todo" }, { text: "Coins add to the score", state: "todo" },
      ] },
    }),
    row("art", { botId: "builder", ...handed("rex", "space"), task: "Send three screenshots", state: "stopped", finishedAt: NOW - 8 * MIN }),
    row("intro", { botId: "builder", ...handed("rex", "space"), task: "Write the intro text", state: "done", finishedAt: NOW - 40 * MIN, review: approved(NOW - 30 * MIN) }),
    row("music", { botId: "audio", ...handed("rex", "space"), task: "Pick the music", state: "done", finishedAt: NOW - 38 * MIN, review: approved(NOW - 28 * MIN, { person: true }) }),
    row("score", { botId: "coder", ...handed("rex", "space"), task: "Count the score", state: "done", finishedAt: NOW - 36 * MIN, review: approved(NOW - 26 * MIN) }),
    row("credits", { botId: "builder", ...handed("rex", "space"), task: "Add the credits screen", state: "done", finishedAt: NOW - 34 * MIN, review: approved(NOW - 24 * MIN) }),
  ]);
  const campaign = goal("spring", "Spring campaign", [
    row("spring", { botId: "maya", department: "Marketing", task: "Spring campaign", state: "waiting", threadId: "t-spring" }),
    row("banner", { botId: "designer", department: "Marketing", ...handed("maya", "spring"), task: "Draw the banner", state: "done", finishedAt: NOW - 6 * MIN, result: "The banner is in banners/spring.png.", files: ["banners/spring.png"] }),
    row("post", { botId: "planner", department: "Marketing", ...handed("maya", "spring"), task: "Schedule the posts", state: "done", finishedAt: NOW - 30 * MIN, review: approved(NOW - 22 * MIN, { person: true }) }),
  ]);
  return { now: NOW, goals: [game, campaign] };
}
