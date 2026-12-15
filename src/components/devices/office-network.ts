import type { LocaleKey } from "@/locales";
import { api } from "@/state/store";

/** One network connector, as GET /api/network-connectors lists it. */
export interface Connector { id: string; name: string; sites: string[]; enrolled: boolean; online: boolean; reaches: string[] | null }
/** What IT runs inside the office: the program's address and the command with its one-time code. */
export interface Install { download: string; run: string }

export const listConnectors = (): Promise<Connector[]> =>
  api<{ connectors?: Connector[] }>("/api/network-connectors").then((answer) => answer.connectors ?? []);

export const addConnector = (name: string, sites: string): Promise<{ connector: Connector; install: Install }> =>
  api("/api/network-connectors", { method: "POST", body: JSON.stringify({ name, sites: parseSites(sites) }) });

export const newConnectorCode = (id: string): Promise<{ install: Install }> =>
  api(`/api/network-connectors/${id}/code`, { method: "POST" });

export const removeConnector = (id: string): Promise<unknown> =>
  api(`/api/network-connectors/${id}`, { method: "DELETE" });

export const parseSites = (text: string): string[] => text.split(/[\s,]+/).filter(Boolean);

export const connectorStateKey = (connector: Connector): LocaleKey =>
  connector.online ? "officeNetwork.online" : connector.enrolled ? "officeNetwork.offline" : "officeNetwork.waiting";

export const connectorTone = (connector: Connector): "success" | "warning" | null =>
  connector.online ? "success" : connector.enrolled ? "warning" : null;

export type ConnectorStep = 1 | 2 | 3;
export function connectorStep(installing: boolean, connector: Connector | null): ConnectorStep {
  if (!installing) return 1;
  return connector?.online ? 3 : 2;
}
