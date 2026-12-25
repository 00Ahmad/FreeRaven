import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { removeTempDir } from "../testing/cleanup.ts";
import { createLedger } from "./ledger.ts";

it("keeps one entry for each site across restarts, and starts empty from a damaged file", async () => {
  const folder = mkdtempSync(join(tmpdir(), "fr-ledger-")), file = join(folder, "finished-apps.json");
  try {
    const ledger = createLedger(file);
    ledger.put({ botId: "lead", project: "/a", pageId: "p1", fingerprint: "one" });
    ledger.put({ botId: "lead", project: "/a", pageId: "p1", fingerprint: "two" });
    ledger.put({ botId: "lead", project: "/b", told: "tooBig" });
    const again = createLedger(file);
    expect(again.get("lead", "/a")).toEqual({ botId: "lead", project: "/a", pageId: "p1", fingerprint: "two" });
    expect(again.get("lead", "/b")?.told).toBe("tooBig");
    expect(again.get("other", "/a")).toBeNull();
    writeFileSync(file, "{");
    expect(createLedger(file).get("lead", "/a")).toBeNull();
  } finally { await removeTempDir(folder); }
});
