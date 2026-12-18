import { describe, expect, it } from "vitest";
import { curatedMatching, huggingFaceModels, modelFit, recommendedPull } from "./local-model-catalog";

describe("local model catalog", () => {
  it("judges fit against the computer's memory", () => {
    expect(modelFit(2, 16)).toBe("great");
    expect(modelFit(7, 16)).toBe("ok");
    expect(modelFit(10, 16)).toBe("tight");
    expect(modelFit(30, 16)).toBe("no");
    expect(modelFit(null, 16)).toBe("unknown");
    expect(modelFit(2, null)).toBe("unknown");
  });
  it("recommends a small model that fits well", () => {
    expect(recommendedPull(4)).toBeNull();
    expect(recommendedPull(16)).not.toBeNull();
    expect(recommendedPull(64)).not.toBeNull();
  });
  it("searches the curated list and maps Hugging Face rows", () => {
    expect(curatedMatching("llama").length).toBeGreaterThan(0);
    expect(curatedMatching("zzzzzz")).toEqual([]);
    const [row] = huggingFaceModels([{ id: "org/repo-GGUF", downloads: 5, gguf: { total: 8e9 } }, { nope: 1 }]);
    expect(row).toMatchObject({ pull: "hf.co/org/repo-GGUF", source: "huggingface" });
  });
});
