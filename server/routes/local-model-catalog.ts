// GET /api/setup/local-models?q=: what the first-run wizard's "Run a model on this computer" list shows: this computer's
// memory (to say what fits), the hand-picked Ollama models, and a live Hugging Face search of GGUF models. Admin scope
// (request-auth's default). Nothing is downloaded here; the page pulls through Ollama itself.
import os from "node:os";
import { curatedMatching, huggingFaceModels, type CatalogModel } from "../../shared/local-model-catalog.ts";
import { PASS, type RouteHandler } from "./pass.ts";

export const LOCAL_MODEL_CATALOG_PATH = "/api/setup/local-models";
const HF_TIMEOUT_MS = 6_000;
const HF_LIMIT = 24;

export interface LocalModelCatalogAnswer {
  ramGb: number;
  models: CatalogModel[];
  /** Hugging Face could not be reached: the page says so beside the Ollama list instead of showing an empty one. */
  huggingFaceDown: boolean;
}

export async function searchHuggingFace(query: string, fetchImpl: typeof fetch = fetch): Promise<CatalogModel[] | null> {
  const params = new URLSearchParams({ filter: "gguf", sort: "downloads", direction: "-1", limit: String(HF_LIMIT) });
  if (query.trim()) params.set("search", query.trim());
  params.append("expand[]", "gguf");
  params.append("expand[]", "downloads");
  try {
    const answer = await fetchImpl(`https://huggingface.co/api/models?${params}`, { signal: AbortSignal.timeout(HF_TIMEOUT_MS), headers: { accept: "application/json" } });
    if (!answer.ok) return null;
    return huggingFaceModels(await answer.json());
  } catch {
    return null;
  }
}

export const localModelCatalogRoutes: RouteHandler = async ({ res, path, method, url, json }) => {
  if (path !== LOCAL_MODEL_CATALOG_PATH || method !== "GET") return PASS;
  res.setHeader("cache-control", "no-store");
  const query = (url.searchParams.get("q") ?? "").slice(0, 80);
  const hf = await searchHuggingFace(query);
  const answer: LocalModelCatalogAnswer = {
    ramGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    models: [...curatedMatching(query), ...(hf ?? [])],
    huggingFaceDown: hf === null,
  };
  return json(res, 200, answer);
};
