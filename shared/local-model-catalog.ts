// The first-run wizard's browsable list of models a person can run on this computer: a short hand-picked Ollama list
// and a live Hugging Face (GGUF) search. Both are downloaded through Ollama (it pulls `hf.co/<repo>` itself), so a
// catalog entry's `pull` is always what `ollama pull` takes.

export type LocalModelSource = "ollama" | "huggingface";

/** How well a model sits in this computer's memory: `great` leaves plenty free, `no` would not load. */
export type ModelFit = "great" | "ok" | "tight" | "no" | "unknown";

export interface CatalogModel {
  /** The name `ollama pull` takes. */
  pull: string;
  name: string;
  source: LocalModelSource;
  /** Download size in gigabytes (an estimate for Hugging Face entries); null when not known. */
  sizeGb: number | null;
  description: string;
  /** Hugging Face only. */
  downloads?: number;
  /** Hugging Face only: the model's page. */
  url?: string;
}

export interface CuratedModel { pull: string; name: string; sizeGb: number; description: string }

/** Hand-picked, in the order a first-timer should meet them: small and fast first. */
export const CURATED_MODELS: readonly CuratedModel[] = [
  { pull: "llama3.2:1b", name: "Llama 3.2 1B", sizeGb: 1.3, description: "Tiny and quick. Good for short answers on any computer." },
  { pull: "llama3.2:3b", name: "Llama 3.2 3B", sizeGb: 2.0, description: "A friendly all-rounder that runs well on most laptops." },
  { pull: "gemma3:4b", name: "Gemma 3 4B", sizeGb: 3.3, description: "Google's compact model. Strong writing for its size." },
  { pull: "phi4-mini", name: "Phi-4 mini", sizeGb: 2.5, description: "Microsoft's small model, careful with reasoning and math." },
  { pull: "qwen2.5:7b", name: "Qwen 2.5 7B", sizeGb: 4.7, description: "Capable in many languages, a good everyday choice." },
  { pull: "qwen2.5-coder:7b", name: "Qwen 2.5 Coder 7B", sizeGb: 4.7, description: "Tuned for writing and fixing code." },
  { pull: "llama3.1:8b", name: "Llama 3.1 8B", sizeGb: 4.9, description: "Meta's well-rounded model with a long memory." },
  { pull: "mistral:7b", name: "Mistral 7B", sizeGb: 4.1, description: "Fast and dependable for everyday questions." },
  { pull: "deepseek-r1:8b", name: "DeepSeek R1 8B", sizeGb: 5.2, description: "Thinks step by step before it answers." },
  { pull: "gemma3:12b", name: "Gemma 3 12B", sizeGb: 8.1, description: "Noticeably smarter; wants a computer with plenty of memory." },
  { pull: "qwen2.5:14b", name: "Qwen 2.5 14B", sizeGb: 9.0, description: "Close to the big hosted models for many tasks." },
  { pull: "gpt-oss:20b", name: "gpt-oss 20B", sizeGb: 14, description: "OpenAI's open model. Needs a powerful computer." },
];

/** What a model needs in memory to run comfortably: its file, a little working space, and room for everything else. */
export const neededRamGb = (sizeGb: number): number => sizeGb * 1.25 + 1.5;

export function modelFit(sizeGb: number | null, ramGb: number | null): ModelFit {
  if (sizeGb === null || ramGb === null || !Number.isFinite(ramGb) || ramGb <= 0) return "unknown";
  const need = neededRamGb(sizeGb);
  if (need <= ramGb * 0.5) return "great";
  if (need <= ramGb * 0.75) return "ok";
  if (need <= ramGb) return "tight";
  return "no";
}

/** The model to put first for a computer with this much memory: the biggest one that still fits `great`. */
export function recommendedPull(ramGb: number | null, models: readonly Pick<CuratedModel, "pull" | "sizeGb">[] = CURATED_MODELS): string | null {
  if (ramGb === null) return null;
  let best: { pull: string; sizeGb: number } | null = null;
  for (const model of models) {
    if (modelFit(model.sizeGb, ramGb) === "great" && (!best || model.sizeGb > best.sizeGb) && model.sizeGb <= 5.2) best = model;
  }
  return best?.pull ?? null;
}

/** A GGUF model's rough download size from its parameter count: about 0.6 bytes a parameter at the usual 4-bit packing. */
export const estimateGgufGb = (parameters: number): number => Math.round((parameters * 0.6) / 1e8) / 10;

interface HfRow { id?: unknown; downloads?: unknown; gguf?: { total?: unknown } | null; pipeline_tag?: unknown }

/** Hugging Face's search answer as catalog entries: only well-formed rows, a pull name Ollama accepts, a size when it said how big. */
export function huggingFaceModels(rows: unknown): CatalogModel[] {
  if (!Array.isArray(rows)) return [];
  const out: CatalogModel[] = [];
  for (const row of rows as HfRow[]) {
    const id = typeof row?.id === "string" ? row.id : "";
    if (!/^[\w.-]+\/[\w.-]+$/.test(id)) continue;
    const total = typeof row.gguf?.total === "number" && row.gguf.total >= 1e8 ? row.gguf.total : null;
    const repo = id.split("/")[1]!.replace(/-?GGUF$/i, "");
    out.push({
      pull: `hf.co/${id}`,
      name: repo || id,
      source: "huggingface",
      sizeGb: total === null ? null : estimateGgufGb(total),
      description: `From ${id.split("/")[0]} on Hugging Face${total === null ? "" : `, about ${Math.round(total / 1e8) / 10} billion parameters`}.`,
      downloads: typeof row.downloads === "number" ? row.downloads : undefined,
      url: `https://huggingface.co/${id}`,
    });
  }
  return out;
}

export function curatedMatching(query: string): CatalogModel[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return CURATED_MODELS
    .filter((model) => words.every((word) => `${model.name} ${model.pull} ${model.description}`.toLowerCase().includes(word)))
    .map((model) => ({ pull: model.pull, name: model.name, source: "ollama" as const, sizeGb: model.sizeGb, description: model.description, url: `https://ollama.com/library/${model.pull.split(":")[0]}` }));
}
