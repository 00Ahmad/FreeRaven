import { api, type Bot } from "@/state/store";

export type ShelfKind = "chat" | "code";
export interface ShelfEntry { id: string; kind: ShelfKind; name: string; description: string; files: number; publishedAt: string }

export const readShelf = (): Promise<ShelfEntry[]> => api<{ bots: ShelfEntry[] }>("/api/bot-shelf").then((answer) => answer.bots);

export const publishToShelf = (botId: string, kind: ShelfKind): Promise<unknown> =>
  api("/api/bot-shelf", { method: "POST", body: JSON.stringify({ botId, kind }) });

export const addFromShelf = (id: string): Promise<Bot> =>
  api<{ bot: Bot }>(`/api/bot-shelf/${id}/install`, { method: "POST", body: "{}" }).then((answer) => answer.bot);

export const removeFromShelf = (id: string): Promise<unknown> => api(`/api/bot-shelf/${id}`, { method: "DELETE" });
