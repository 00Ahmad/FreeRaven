import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { removeTempDir } from "../../server/testing/cleanup.ts";
import { launchRestartableServer, type RestartableServer } from "../../server/testing/restartable-server.ts";
import { mountPreview, type MountedPreview } from "./preview-fixture.ts";

const ENTRY = "/scripts/testing/threads-preview.tsx";

export const GAME = "Game development";
export const MARKETING = "Marketing";
const STAFF = [
  ["Rex", GAME, "Chief"], ["Builder", GAME, "Level design"], ["Audio", GAME, "Sound"], ["Tester", GAME, "Finds bugs"], ["Coder", GAME, "Developer"],
  ["Maya", MARKETING, "Chief"], ["Designer", MARKETING, "Graphics"], ["Planner", MARKETING, "Campaigns"], ["Analyst", MARKETING, "Numbers"],
] as const;
export type Staff = (typeof STAFF)[number][0];

/** A Chief on Full access hands Full access on, so the Chiefs of the bots that ask must ask first as well. */
const ASKS_FIRST: readonly Staff[] = ["Rex", "Audio", "Maya", "Planner"];

const todos = (done: number, ...steps: string[]) => steps.map((content, index) => ({ content, status: index < done ? "completed" : index === done ? "in_progress" : "pending", activeForm: content }));
const HANDED_ID = '"requestId":\\s*"([\\w-]+)"';

export interface WorkOffice {
  server: RestartableServer;
  ids: Record<Staff, string>;
  api<T = any>(path: string, body?: unknown, method?: string): Promise<T>;
  /** Lets a bot's held turn end. */
  finish(name: Staff): void;
  /** The real screens, served once their libraries are ready so that a browser's own load limit isn't spent on them. */
  openPage(): Promise<string>;
  close(): Promise<void>;
}

/** An isolated app with two departments of fake bots at work: a plan with steps, a question, an approval, a failure, work
 * that waits for other work, and a bot doing one task alone. */
export async function startWorkOffice(): Promise<WorkOffice> {
  const temporary = mkdtempSync(join(tmpdir(), "fr-work-office-"));
  const server = await launchRestartableServer({ scripted: true });
  const { planPath, url } = server;
  let preview: MountedPreview | undefined;
  const close = async () => { await preview?.close(); await server.close(); await removeTempDir(temporary); };
  try {
    const api = async (path: string, body?: unknown, method = body === undefined ? "GET" : "POST") => {
      const response = await fetch(url + path, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(`${method} ${path}: ${JSON.stringify(result)}`);
      return result;
    };
    const { bots } = await api("/api/bots?messages=0") as { bots: Array<{ id: string; defaultBot?: object }> };
    for (const bot of bots) if (bot.defaultBot) await api(`/api/bots/${bot.id}`, { welcomed: true }, "PATCH");
    const ids = {} as Record<Staff, string>;
    for (const [name, section, title] of STAFF) {
      ids[name] = (await api("/api/bots", { name, title, section })).bot.id;
      if (title === "Chief") await api(`/api/bots/${ids[name]}`, { chiefOfStaff: true }, "PATCH");
      if (ASKS_FIRST.includes(name)) await api(`/api/bots/${ids[name]}`, { approvalMode: "ask", applyToAllThreads: true }, "PATCH");
    }
    const gate = (name: Staff) => join(temporary, `finish-${name}`);
    const hand = (to: Staff, message: string, more: object = {}, capture?: string) => ({ arguments: { bot_ids: [ids[to]], message, ...more }, ...(capture ? { capture: { [capture]: HANDED_ID } } : {}) });
    writeFileSync(planPath, JSON.stringify({
      [ids.Rex]: {
        todos: todos(3, "Plan the game", "Draw the hero", "Build level 1", "Build level 2 and the sounds", "Test it", "Publish"),
        steps: [
          hand("Builder", "Build level 2\nTen platforms, three enemies.", { done_when: "It can be finished in two minutes." }, "level"),
          hand("Audio", "Make the jump sound", {}, "sound"),
          hand("Tester", "Test both levels", { waits_for: ["{{level}}", "{{sound}}"] }),
        ],
        reply: "Handed out.", resumeReply: "Space Runner is ready.",
      },
      [ids.Builder]: { todos: todos(2, "Lay out the platforms", "Place the coins", "Adding enemies", "Balance it"), gateFile: gate("Builder"), reply: "Level 2 plays from start to finish." },
      [ids.Audio]: { todos: todos(2, "Record", "Trim", "Export"), steps: [{ server: "ogb", tool: "ask_user", arguments: { question: "Is the shorter sound OK?", choices: ["Yes", "No"] } }], timeoutMs: 600_000, reply: "The jump sound is in the game." },
      [ids.Tester]: { reply: "Both levels pass." },
      [ids.Coder]: { todos: todos(1, "Find the cause", "Fixing the save file", "Check it"), gateFile: gate("Coder"), reply: "Saves work again." },
      [ids.Maya]: { steps: [hand("Designer", "Draw the banner"), hand("Planner", "Schedule the posts")], reply: "Handed out.", resumeReply: "The campaign is ready." },
      [ids.Designer]: { failWith: "The image tool gave an error." },
      [ids.Planner]: { approve: { tool_name: "Bash", input: { command: "git push origin campaign" } }, reply: "The posts are scheduled.", replyIfDenied: "The posts are not scheduled." },
      [ids.Analyst]: { reply: "4,210 visitors last week." },
    }));
    const ask = (name: Staff, text: string) => api(`/api/bots/${ids[name]}/messages`, { text });
    await Promise.all([ask("Rex", "Build Space Runner"), ask("Coder", "Fix the lost saves in Puzzle Island"), ask("Maya", "Run the spring campaign"), ask("Analyst", "Count last week's visitors")]);
    const openPage = async () => {
      preview ??= await mountPreview({ info: { url } }, { entry: ENTRY, route: "/__office.html", title: "Work office", logLevel: "warn" });
      await (await fetch(new URL(ENTRY, preview.previewUrl))).text();
      return preview.previewUrl;
    };
    return { server, openPage, ids, api: api as WorkOffice["api"], finish: (name) => { if (!existsSync(gate(name))) writeFileSync(gate(name), "done"); }, close };
  } catch (cause) {
    await close();
    throw cause;
  }
}
