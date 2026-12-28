import type { RetrievedMemoryFragment } from "./types";

export interface RankInputs {
  similarity: number;
  updatedAt: Date;
  now: Date;
  /** Half-life in days for recency decay. */
  recencyHalfLifeDays?: number;
}

export function computeRankScore(input: RankInputs): number {
  const halfLife = input.recencyHalfLifeDays ?? 30;
  const ageMs = Math.max(0, input.now.getTime() - input.updatedAt.getTime());
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  const recency = Math.exp((-Math.LN2 * ageDays) / halfLife);
  const relevance = Math.min(1, Math.max(0, input.similarity));
  return 0.65 * relevance + 0.35 * recency;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function rankFragments(
  fragments: RetrievedMemoryFragment[],
  now: Date,
): RetrievedMemoryFragment[] {
  return [...fragments]
    .map((f) => ({
      ...f,
      score: computeRankScore({
        similarity: f.score,
        updatedAt: f.meta?.updatedAtMs ? new Date(Number(f.meta.updatedAtMs)) : now,
        now,
      }),
    }))
    .sort((a, b) => b.score - a.score);
}

export function applyCharacterBudget(
  fragments: RetrievedMemoryFragment[],
  maxChars: number,
): RetrievedMemoryFragment[] {
  const out: RetrievedMemoryFragment[] = [];
  let used = 0;
  for (const fragment of fragments) {
    const need = fragment.text.length;
    if (used + need > maxChars) {
      break;
    }
    out.push(fragment);
    used += need;
  }
  return out;
}

export function keywordScore(haystack: string, keywords: string[]): number {
  if (keywords.length === 0) {
    return 0;
  }
  const lower = haystack.toLowerCase();
  let hits = 0;
  for (const kw of keywords) {
    if (kw && lower.includes(kw.toLowerCase())) {
      hits += 1;
    }
  }
  return hits / keywords.length;
}