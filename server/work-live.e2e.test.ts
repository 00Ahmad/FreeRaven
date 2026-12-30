// Real server and the repository's fake engines: the maps answer by version, and the live stream says when to read again.
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("answers an unchanged map with 304, pushes a bare notice on a change, and answers by version again after it", async () => {
  const fixture = await launchVerificationServer({ ...process.env });
  const { url } = fixture.info;
  const control = (args: string[]) => runControlFr([...args, "--url", url]) as Promise<any>;
  const read = (path: string, etag?: string) =>
    fetch(`${url}${path}`, { headers: { origin: url, ...(etag ? { "if-none-match": etag } : {}) }, signal: AbortSignal.timeout(30_000) });
  const events = await openSse(`${url}/api/events`, { origin: url });
  try {
    for (const path of ["/api/team-map", "/api/work", "/api/work?range=week"]) {
      const first = await read(path);
      expect(first.status).toBe(200);
      const etag = first.headers.get("etag")!;
      expect(etag).toMatch(/^W\/"[\w-]+"$/);
      expect(first.headers.get("cache-control")).toBe("private, no-cache");
      await first.json();
      const again = await read(path, etag);
      expect(again.status).toBe(304);
      expect(again.headers.get("etag")).toBe(etag);
      expect(await again.text()).toBe("");
    }
    const before = (await read("/api/team-map")).headers.get("etag")!;

    const seen = events.frames.length;
    const { bot } = await control(["new-bot", "--name", "Mapped"]);
    expect(bot.id).toBeTruthy();
    const notice = await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 15_000);
    expect(Object.keys(notice).sort()).toEqual(["kind", "seq"]);

    const after = await read("/api/team-map", before);
    expect(after.status).toBe(200);
    expect(((await after.json()) as { bots: Array<{ botId: string; state: string }> }).bots).toContainEqual(expect.objectContaining({ botId: bot.id, state: "idle" }));
  } finally {
    events.close();
    await fixture.close();
  }
}, 120_000);
