import { computeRankScore, cosineSimilarity, rankFragments } from "./ranking";
import type { RetrievedMemoryFragment } from "./types";

describe("ranking", () => {
  it("prefers higher similarity when recency is equal", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const updated = new Date("2025-12-01T00:00:00Z");
    const high = computeRankScore({ similarity: 0.9, updatedAt: updated, now });
    const low = computeRankScore({ similarity: 0.2, updatedAt: updated, now });
    expect(high).toBeGreaterThan(low);
  });

  it("cosineSimilarity returns 1 for identical vectors", () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
  });

  it("sorts fragments by blended score", () => {
    const now = new Date();
    const fragments: RetrievedMemoryFragment[] = [
      {
        kind: "EPISODIC",
        id: "a",
        text: "a",
        score: 0.2,
        organizationId: "o",
        surface: "SUPPORT",
        meta: { updatedAtMs: now.getTime() - 86_400_000 },
      },
      {
        kind: "EPISODIC",
        id: "b",
        text: "b",
        score: 0.95,
        organizationId: "o",
        surface: "SUPPORT",
        meta: { updatedAtMs: now.getTime() },
      },
    ];
    const ranked = rankFragments(fragments, now);
    expect(ranked[0]?.id).toBe("b");
  });
});