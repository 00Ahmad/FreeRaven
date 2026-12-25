import { realpath } from "node:fs/promises";
import { basename } from "node:path";
import type { PublishedPageCard } from "../../shared/published-page.ts";
import type { Coordinator } from "../coordinator.ts";
import type { PageOutcome, PublishInput } from "../pages/publisher.ts";
import type { PagesStore } from "../pages/store.ts";
import type { PageFile } from "../pages/bundle.ts";
import { decide, type Decision } from "./decide.ts";
import { finishedJob, type FinishedJob, type Lead } from "./job.ts";
import type { FinishedAppsLedger } from "./ledger.ts";
import { readSite, type Site, type SiteProblem } from "./site-files.ts";
import { findSites, newestSite, type SiteProject } from "./site-folders.ts";

/** A job's last answer and the changes around it land together within this. */
const SETTLE_MS = 1_000;
const ENDED_WITHIN_MS = 60_000;
const MAX_SITES_PER_LEAD = 5;
const MAX_HANDLED = 5_000;

export interface FinishedAppsDeps {
  /** False where "only you" can't be promised, or while the workspace is being moved. */
  enabled(): boolean;
  coordinator(): Pick<Coordinator, "inThread" | "node" | "job">;
  /** Whether the bot leads a department and may make pages. */
  isLead(botId: string): boolean;
  /** The folder only this conversation's turns work in, or null when it has none. */
  folderOf(lead: Lead): string | null;
  pages: Pick<PagesStore, "list">;
  publish(input: Pick<PublishInput, "botId" | "threadId" | "title" | "pageId" | "post" | "visibility"> & { source: string; files: PageFile[] }): Promise<PageOutcome>;
  ledger: FinishedAppsLedger;
  cardsIn(threadId: string): PublishedPageCard[];
  /** Puts the new app's card in the conversation; its message id, or null when the conversation is gone. */
  showAdded(askedIn: Lead, card: PublishedPageCard): string | null;
  tellProblem(askedIn: Lead, title: string, problem: SiteProblem): void;
  untitled(askedIn: Lead): string;
  log(line: string): void;
  settleMs?: number;
  now?(): number;
}

/** Adds the website a department finished for a person to their Published apps, for them alone. */
export function createFinishedApps(deps: FinishedAppsDeps) {
  const now = deps.now ?? Date.now;
  const waiting = new Set<string>();
  const handled = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let working: Promise<void> = Promise.resolve();

  const remember = (rootIds: readonly string[]) => {
    for (const id of rootIds) handled.add(id);
    for (const id of handled) { if (handled.size <= MAX_HANDLED) break; handled.delete(id); }
  };

  /** Every conversation this lead's work, or the request it came with, ever ran in. */
  const workThreadsOf = (job: FinishedJob, lead: Lead): Set<string> => {
    const rows = [...deps.coordinator().job(job.askedIn.threadId, 0).rows, ...deps.coordinator().job(lead.threadId, 0, lead.botId).rows];
    return new Set([job.askedIn.threadId, lead.threadId, ...rows.map((row) => row.assignee.destination.threadId)]);
  };

  function decideOn(job: FinishedJob, lead: Lead, project: SiteProject, title: string, fingerprint?: string): Decision {
    const workThreads = workThreadsOf(job, lead);
    return decide({ entry: deps.ledger.get(lead.botId, project.folder), pages: deps.pages.list(), folders: project.sites.map((each) => each.folder),
      title, fingerprint, workThreads, cards: [...workThreads].flatMap(deps.cardsIn) });
  }

  async function publish(job: FinishedJob, lead: Lead, project: SiteProject, site: Site, title: string, decision: Exclude<Decision, { do: "nothing" }>): Promise<void> {
    const outcome = await deps.publish({
      botId: lead.botId, threadId: job.askedIn.threadId, files: site.files, visibility: "owner",
      ...(decision.do === "update"
        ? { title: decision.page.title, pageId: decision.page.pageId, source: decision.page.source, post: () => null }
        : { title, source: site.source, post: (_text: string, card: PublishedPageCard) => deps.showAdded(job.askedIn, { ...card, added: true }) }),
    });
    if (outcome.status !== 200 || !outcome.card?.pageId) return deps.log(`${title} was not added: ${outcome.text}`);
    deps.ledger.put({ botId: lead.botId, project: project.folder, pageId: outcome.card.pageId, fingerprint: site.fingerprint });
  }

  function tellOnce(job: FinishedJob, lead: Lead, project: SiteProject, title: string, problem: SiteProblem): void {
    const entry = deps.ledger.get(lead.botId, project.folder);
    if (entry?.told === problem) return;
    deps.tellProblem(job.askedIn, title, problem);
    deps.ledger.put({ ...entry, botId: lead.botId, project: project.folder, told: problem });
  }

  async function settleProject(job: FinishedJob, lead: Lead, project: SiteProject, root: string): Promise<void> {
    const newest = newestSite(project);
    if (newest.changedAt < job.startedAt) return;
    const read = await readSite(newest, root);
    const title = (read.ok ? read.site.title : read.title) || (project.folder === root ? deps.untitled(job.askedIn) : basename(project.folder));
    const decision = decideOn(job, lead, project, title, read.ok ? read.site.fingerprint : undefined);
    if (decision.do === "nothing") return;
    if (read.ok) await publish(job, lead, project, read.site, title, decision);
    else tellOnce(job, lead, project, title, read.problem);
  }

  async function settleJob(job: FinishedJob): Promise<void> {
    for (const lead of job.leads) {
      const folder = deps.folderOf(lead);
      const root = folder && await realpath(folder).catch(() => null);
      if (!root) continue;
      for (const project of (await findSites(root)).slice(0, MAX_SITES_PER_LEAD)) await settleProject(job, lead, project, root);
    }
  }

  function endedJobs(threadIds: readonly string[]): FinishedJob[] {
    const coordinator = deps.coordinator();
    const rootIds = new Set(threadIds.flatMap((threadId) => coordinator.inThread(threadId, { since: now() - ENDED_WITHIN_MS }).map((row) => row.rootId)));
    const jobs: FinishedJob[] = [];
    for (const rootId of rootIds) {
      if (handled.has(rootId)) continue;
      const root = coordinator.node(rootId);
      const job = root && finishedJob(coordinator.job(root.threadId, root.createdAt).rows, deps.isLead);
      if (!job) continue;
      remember(job.rootIds);
      jobs.push(job);
    }
    return jobs;
  }

  async function settle(): Promise<void> {
    const threadIds = [...waiting];
    waiting.clear();
    if (!deps.enabled()) return;
    for (const job of endedJobs(threadIds)) {
      try { await settleJob(job); } catch (error) { deps.log(String(error)); }
    }
  }

  return {
    /** Work in these conversations moved on. */
    changed(threadIds: Iterable<string>): void {
      for (const threadId of threadIds) waiting.add(threadId);
      if (timer || !waiting.size) return;
      timer = setTimeout(() => {
        timer = undefined;
        working = working.then(settle).catch((error: unknown) => deps.log(String(error)));
      }, deps.settleMs ?? SETTLE_MS);
      timer.unref?.();
    },
  };
}
