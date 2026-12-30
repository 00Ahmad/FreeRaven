import type { ServerResponse } from "node:http";

export interface RecordedResponse {
  res: ServerResponse;
  headers: Record<string, string>;
  status?: number;
  body?: unknown;
  ended: boolean;
}

/** A response that records what a route sends: headers, a bare status (`writeHead` + `end`) or a `json` answer. */
export function recordedResponse(): RecordedResponse & { json(res: ServerResponse, status: number, body: unknown): void } {
  const out: RecordedResponse & { json(res: ServerResponse, status: number, body: unknown): void } = {
    headers: {},
    ended: false,
    res: undefined as unknown as ServerResponse,
    json: (_res, status, body) => {
      out.status = status;
      out.body = body;
      out.ended = true;
    },
  };
  out.res = {
    setHeader: (name: string, value: string) => { out.headers[name.toLowerCase()] = String(value); },
    writeHead: (status: number) => { out.status = status; },
    end: () => { out.ended = true; },
  } as unknown as ServerResponse;
  return out;
}
