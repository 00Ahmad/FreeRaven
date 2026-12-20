import { draftBody, draftFromPaste } from "@/components/mcp-draft";
import { readMcpPaste } from "@/lib/mcp-paste";
import { updateMcpServers } from "@/lib/mcp-servers";
import { api } from "@/state/store";
import { MCP_LIBRARY, type McpLibraryEntry } from "../../shared/mcp-library";

interface Listed { servers?: Array<{ name: string }> }

/** The setup line with the values typed for the entry's `needs` put where its YOUR_<KEY> placeholders stand. */
export function pasteWithValues(entry: McpLibraryEntry, values: Readonly<Record<string, string>> = {}): string {
  return (entry.needs ?? []).reduce((paste, key) => {
    const value = (values[key] ?? "").trim();
    if (!value) return paste;
    return paste.replaceAll(`YOUR_${key}`, /[\s"'\\]/.test(value) ? JSON.stringify(value) : value);
  }, entry.paste);
}

/** Whether the entry's line still has a gap the person has to fill in before it can be added. */
export function mcpNeedsInput(entry: McpLibraryEntry, values: Readonly<Record<string, string>> = {}): boolean {
  return /YOUR_|<[^>]+>|\$\{?[A-Z_]+/.test(pasteWithValues(entry, values));
}

export async function listMcpServerNames(): Promise<string[]> {
  const result = await api<Listed>("/api/mcp/servers");
  updateMcpServers((result.servers ?? []) as never);
  return (result.servers ?? []).map((server) => server.name);
}

/** Adds one catalog server by the same road the setup wizard takes, then turns it on. */
export async function addMcpFromLibrary(id: string, values: Readonly<Record<string, string>> = {}): Promise<void> {
  const entry = MCP_LIBRARY.find((each) => each.id === id);
  const paste = entry ? readMcpPaste(pasteWithValues(entry, values)) : null;
  if (!entry || !paste?.ok || !paste.servers[0]) throw new Error(entry?.name ?? id);
  const body = draftBody({ ...draftFromPaste(paste.servers[0]), name: entry.id }, undefined);
  if (!body.ok) throw new Error(entry.name);
  await api("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name: entry.id, ...body.body }) });
  await api(`/api/mcp/servers/${encodeURIComponent(entry.id)}`, { method: "PATCH", body: JSON.stringify({ enabled: true }) }).catch(() => {});
}

export async function removeMcpServer(name: string): Promise<void> {
  await api(`/api/mcp/servers/${encodeURIComponent(name)}`, { method: "DELETE" });
}
