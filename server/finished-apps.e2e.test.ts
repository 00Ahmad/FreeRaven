import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { PublishedApp } from "../shared/published-apps.ts";
import type { WireMessage } from "../shared/wire.ts";
import { PAGE_MAX_BYTES } from "../shared/published-page.ts";
import { removeTempDir } from "./testing/cleanup.ts";
import { launchRestartableServer, type RestartableServer } from "./testing/restartable-server.ts";

const becomes = (read: () => unknown, wanted: unknown) => vi.waitFor(async () => expect(await read()).toEqual(wanted), { timeout: 30_000, interval: 200 });
/** Longer than the pause between a job's end and the look at its folder. */
const quiet = () => new Promise((resolve) => setTimeout(resolve, 3_000));

let server: RestartableServer;
let gates = "";
beforeAll(async () => { gates = mkdtempSync(join(tmpdir(), "fr-finished-apps-")); server = await launchRestartableServer({ scripted: true }); }, 60_000);
afterAll(async () => { await server?.close(); await removeTempDir(gates); });

const api = async (path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<any> => {
  const response = await fetch(server.url + path, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  const result = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${JSON.stringify(result)}`);
  return result;
};
interface Bot { id: string; threadId: string }
const hire = async (name: string, section?: string, chief = false): Promise<Bot> => {
  const { bot } = await api("/api/bots", { name, title: "Maker", ...(section ? { section } : {}) });
  if (chief) await api(`/api/bots/${bot.id}`, { chiefOfStaff: true }, "PATCH");
  return { id: bot.id, threadId: bot.threadId };
};
const plan = (entries: Record<string, unknown>) => writeFileSync(server.planPath, JSON.stringify({ ...JSON.parse(readFileSync(server.planPath, "utf8")), ...entries }));
const folderOf = (bot: Bot, threadId = bot.threadId) => join(server.dataDir, "task-workspaces", bot.id, threadId);
const write = (folder: string, files: Record<string, string>) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
};
const site = (name: string, words = "Hello") => ({
  "index.html": `<!doctype html><title>${name}: ${words}</title><meta property="og:site_name" content="${name}"><p>${words}</p>`, "BRIEF.md": "Our plan", [`${name}.zip`]: "x",
});
const messages = async (threadId: string): Promise<WireMessage[]> => (await api(`/api/threads/${threadId}/messages`)).messages;
const cards = async (threadId: string) => (await messages(threadId)).flatMap((message) => message.publishedPage ?? []);
const apps = async (name: string): Promise<PublishedApp[]> => (await api("/api/published-apps")).apps.filter((app: PublishedApp) => app.title === name);
const stored = (app: PublishedApp, path: string) => join(server.dataDir, "owner-pages", app.id.replace("page-", ""), path);

/** One request to a bot whose turn ends only after `during` has run. */
async function job(bot: Bot, during: () => void | Promise<void>, script: object = {}): Promise<void> {
  const gate = join(gates, `${bot.id}-gate`);
  rmSync(gate, { force: true });
  plan({ [bot.id]: { gateFile: gate, reply: "Done.", ...script } });
  const answers = async () => (await messages(bot.threadId)).filter((message) => message.role === "bot" && message.kind === "text" && message.text === "Done.").length;
  const before = await answers();
  await api(`/api/bots/${bot.id}/messages`, { text: "Please work on the website" });
  await becomes(() => existsSync(folderOf(bot)), true);
  await during();
  writeFileSync(gate, "go");
  await becomes(answers, before + 1);
}

it("adds a lead's finished website for the person alone, updates the same app, and leaves it removed once removed", async () => {
  const lead = await hire("Rift Lead", "Rift", true);
  await job(lead, () => write(folderOf(lead), site("Rift")));
  await becomes(async () => (await apps("Rift")).length, 1);
  const [added] = await apps("Rift");
  expect(added).toMatchObject({ access: "owner", bot: { id: lead.id }, threadId: lead.threadId });
  expect(await cards(lead.threadId)).toEqual([expect.objectContaining({ state: "live", title: "Rift", visibility: "owner", added: true, url: added!.url })]);
  expect((await messages(lead.threadId)).at(-1)?.text).toBe(`Rift was added to your Published apps. Only you can open it. ${added!.url}`);
  expect(existsSync(stored(added!, "BRIEF.md"))).toBe(false);
  expect(existsSync(stored(added!, "Rift.zip"))).toBe(false);
  expect(await (await fetch(added!.url)).text()).toContain("Hello");

  await job(lead, () => {});
  await quiet();
  expect((await apps("Rift"))[0]).toEqual(added);

  await job(lead, () => write(join(folderOf(lead), "dist"), site("Rift", "Fixed")));
  await becomes(() => readFileSync(stored(added!, "index.html"), "utf8"), expect.stringContaining("Fixed"));
  expect((await apps("Rift")).map((app) => app.id)).toEqual([added!.id]);
  expect(await cards(lead.threadId)).toHaveLength(1);

  await api(`/api/published-pages/${added!.id.replace("page-", "")}/unpublish`, {});
  await server.stop();
  await server.start();
  await job(lead, () => write(join(folderOf(lead), "dist"), site("Rift", "Fixed again")));
  await quiet();
  expect(await apps("Rift")).toEqual([]);
}, 120_000);

it.concurrent("waits for the whole team, and shows the app where the person asked", async () => {
  const [raven, lead, helper] = [await hire("Front Desk"), await hire("Bakery Lead", "Bakery", true), await hire("Bakery Coder", "Bakery")];
  const gate = join(gates, "helper");
  const hand = (to: Bot) => ({ arguments: { bot_ids: [to.id], message: "Build the bakery website" } });
  plan({ [lead.id]: { steps: [hand(helper)], reply: "Handed out.", resumeReply: "The bakery website is ready." }, [helper.id]: { gateFile: gate, reply: "Built." }, [raven.id]: { steps: [hand(lead)], reply: "Passed on.", resumeReply: "Done." } });
  await api(`/api/bots/${raven.id}/messages`, { text: "I need a bakery website" });
  const row = async (bot: Bot) => (await api("/api/work")).goals.flatMap((goal: any) => goal.rows).find((each: any) => each.botId === bot.id);
  await becomes(async () => (await row(helper))?.state, "working");
  const leadThread = (await row(lead)).threadId as string;
  write(folderOf(lead, leadThread), site("Bakery"));
  await quiet();
  expect(await apps("Bakery")).toEqual([]);
  writeFileSync(gate, "go");
  await becomes(async () => (await apps("Bakery")).length, 1);
  expect(await cards(raven.threadId)).toEqual([expect.objectContaining({ title: "Bakery", added: true })]);
  expect(await cards(leadThread)).toEqual([]);
}, 90_000);

it.concurrent("updates the page a teammate already published for the same work instead of adding a second one", async () => {
  const [raven, lead] = [await hire("Publisher"), await hire("Arcade Lead", "Arcade", true)];
  await job(lead, () => {}, { steps: [{ arguments: { bot_ids: [raven.id], message: "Put the arcade in Published apps" } }], reply: "Asked.", resumeReply: "Done.", gateFile: undefined });
  const copy = (await api("/api/work")).goals.flatMap((goal: any) => goal.rows).find((each: any) => each.botId === raven.id).threadId as string;
  write(join(folderOf(raven, copy), "arcade"), site("Arcade"));
  const published = async () => (await messages(copy)).filter((message) => message.text === "Published.").length;
  plan({ [raven.id]: { steps: [{ tool: "publish_page", arguments: { path: join(folderOf(raven, copy), "arcade"), title: "Arcade", visibility: "owner" } }], reply: "Published." } });
  await api(`/api/bots/${raven.id}/messages`, { text: "Publish it", threadId: copy });
  await becomes(async () => (await apps("Arcade")).length, 1);
  const [first] = await apps("Arcade");
  await job(lead, () => write(folderOf(lead), site("Arcade", "Fixed")));
  await becomes(() => readFileSync(stored(first!, "index.html"), "utf8"), expect.stringContaining("Fixed"));
  expect((await apps("Arcade")).map((app) => app.id)).toEqual([first!.id]);

  const before = await published();
  await api(`/api/bots/${raven.id}/messages`, { text: "Publish it again", threadId: copy });
  await becomes(published, before + 1);
  expect((await apps("Arcade")).map((app) => app.id)).toEqual([first!.id]);
}, 90_000);

it.concurrent("says once why a site can't be added, and adds it when it can", async () => {
  const lead = await hire("Photo Lead", "Photos", true);
  const told = async () => (await messages(lead.threadId)).filter((message) => message.text?.includes("too big for Published apps"));
  const tooBig = () => write(folderOf(lead), { ...site("Photos"), "big.png": "x".repeat(PAGE_MAX_BYTES) });
  await job(lead, tooBig);
  await becomes(async () => (await told()).length, 1);
  await job(lead, tooBig);
  await quiet();
  expect(await told()).toHaveLength(1);
  expect(await apps("Photos")).toEqual([]);
  await job(lead, () => write(folderOf(lead), { "big.png": "x" }));
  await becomes(async () => (await apps("Photos")).length, 1);

  const [photos] = await apps("Photos");
  await api(`/api/published-pages/${photos!.id.replace("page-", "")}/unpublish`, {});
  await job(lead, tooBig);
  await quiet();
  expect(await told()).toHaveLength(1);
}, 90_000);

it.concurrent("adds nothing for a bot that leads no department", async () => {
  const [alone, member] = [await hire("Loner", undefined, true), await hire("Member", "Leaderless")];
  await job(alone, () => write(folderOf(alone), site("Solo")));
  await job(member, () => write(folderOf(member), site("Team")));
  await quiet();
  expect([...await apps("Solo"), ...await apps("Team")]).toEqual([]);
}, 60_000);
