import type { EmbeddingProvider } from "../types";

/**
 * Deterministic local embedder for tests and fallback when no external model is configured.
 * Not suitable for production semantic quality — production should inject a real provider.
 */
export function createHashEmbeddingProvider(dimensions = 32): EmbeddingProvider {
  return {
    modelId: "hash-local-v1",
    dimensions,
    async embed(text: string): Promise<number[]> {
      const vec = new Array<number>(dimensions).fill(0);
      const normalized = text.toLowerCase().trim();
      for (let i = 0; i < normalized.length; i++) {
        const code = normalized.charCodeAt(i);
        const idx = (code * (i + 1)) % dimensions;
        vec[idx]! += ((code % 97) + 1) / 97;
      }
      let norm = 0;
      for (const v of vec) {
        norm += v * v;
      }
      norm = Math.sqrt(norm) || 1;
      return vec.map((v) => v / norm);
    },
  };
}