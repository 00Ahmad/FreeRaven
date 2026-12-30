import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { RequestAuth } from "../request-auth.ts";
import type { RouteContext } from "./pass.ts";

/** A view is worked out again at least this often, so what ages out of it, or changes without a store event, shows. */
export const VIEW_MAX_AGE_MS = 30_000;
export const READERS_KEPT = 200;

export interface VersionedReadDeps {
  /** Moves whenever anything a view is made of may have changed. */
  generation(): number;
  now?: () => number;
  maxAgeMs?: number;
  limit?: number;
}

export interface ViewParts<T> {
  /** One reader and one view: a view kept under it is only ever sent to the same reader. */
  key: string;
  compute(): T;
  /** What the version is taken over, when part of the body changes on every read (a clock). */
  versioned?(body: T): unknown;
  /** The body as sent at `at`, from the one kept. */
  stamp?(body: T, at: number): T;
}

interface Kept {
  generation: number;
  freshUntil: number;
  etag: string;
  body: unknown;
}

/** Who reads, as far as what they are shown can differ: the people they may see for, and what this sign-in may do. */
export function readerKey(auth: RequestAuth, viewer: { kind: string; email?: string }): string {
  const { scopes, ...who } = auth;
  const signIn = who.kind === "session" ? { kind: who.kind, session: who.session.id, via: who.via } : who;
  return JSON.stringify([viewer.kind, viewer.email ?? "", signIn, [...scopes].sort()]);
}

export function ifNoneMatches(header: string | string[] | undefined, etag: string): boolean {
  if (!header) return false;
  const bare = (tag: string) => tag.trim().replace(/^W\//, "");
  const wanted = bare(etag);
  return (Array.isArray(header) ? header.join(",") : header).split(",").some((tag) => bare(tag) === wanted || tag.trim() === "*");
}

function versionOf(key: string, body: unknown): string {
  return `W/"${createHash("sha256").update(key).update("\n").update(JSON.stringify(body)).digest("base64url").slice(0, 27)}"`;
}

/** Answers a GET with a version per reader and view: 304 with no body when the reader holds it, and the work to make the
 * view only after something changed. */
export function createVersionedReads(deps: VersionedReadDeps) {
  const now = deps.now ?? Date.now;
  const maxAgeMs = deps.maxAgeMs ?? VIEW_MAX_AGE_MS;
  const limit = deps.limit ?? READERS_KEPT;
  const kept = new Map<string, Kept>();

  function current<T>(parts: ViewParts<T>, at: number): Kept {
    const held = kept.get(parts.key);
    kept.delete(parts.key);
    let next = held;
    if (!held || held.generation !== deps.generation() || at >= held.freshUntil) {
      const generation = deps.generation();
      const body = parts.compute();
      const etag = versionOf(parts.key, parts.versioned ? parts.versioned(body) : body);
      next = { generation, freshUntil: at + maxAgeMs, etag, body: held?.etag === etag ? held.body : body };
    }
    kept.set(parts.key, next!);
    if (kept.size > limit) kept.delete(kept.keys().next().value!);
    return next!;
  }

  return {
    answer<T>({ req, res, json }: Pick<RouteContext, "json"> & { req: Pick<IncomingMessage, "headers">; res: ServerResponse }, parts: ViewParts<T>): void {
      const at = now();
      const view = current(parts, at);
      res.setHeader("etag", view.etag);
      res.setHeader("cache-control", "private, no-cache");
      if (ifNoneMatches(req.headers["if-none-match"], view.etag)) {
        res.writeHead(304);
        res.end();
        return;
      }
      json(res, 200, parts.stamp ? parts.stamp(view.body as T, at) : view.body);
    },
    forget(): void {
      kept.clear();
    },
  };
}
