import type { Pool } from "pg";
import { PgVectorMemoryStore } from "./pg-vector-store";
import type { MemoryScope } from "../types";

const scope: MemoryScope = {
  organizationId: "11111111-1111-4111-8111-111111111111",
  surface: "SUPPORT",
};

function mockPool(handlers: Record<string, (sql: string, params?: unknown[]) => unknown>): Pool {
  return {
    query: async (sql: string, params?: unknown[]) => {
      for (const key of Object.keys(handlers)) {
        if (sql.includes(key)) {
          return handlers[key]!(sql, params);
        }
      }
      if (sql.includes("pg_extension")) {
        return { rows: [{ exists: false }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;
}

describe("PgVectorMemoryStore", () => {
  it("reports pgvector unavailable when extension missing", async () => {
    const store = new PgVectorMemoryStore(mockPool({}), { embeddingDimensions: 32 });
    const caps = await store.probeCapabilities();
    expect(caps.pgvectorAvailable).toBe(false);
  });

  it("falls back to array similarity when vector search fails", async () => {
    const store = new PgVectorMemoryStore(
      mockPool({
        "pg_extension": () => ({ rows: [{ exists: true }] }),
        "embedding <=>": () => {
          throw new Error("type vector does not exist");
        },
        agent_memory_semantic: () => ({
          rows: [
            {
              id: "s1",
              organization_id: scope.organizationId,
              surface: "SUPPORT",
              title: "T",
              content_redacted: "alpha beta",
              updated_at: new Date(),
              embedding_data: [1, 0, 0],
            },
          ],
        }),
      }),
      { embeddingDimensions: 3 },
    );
    const hits = await store.searchSemantic(scope, {
      limit: 3,
      queryEmbedding: [1, 0, 0],
      queryText: "alpha",
    });
    expect(hits.length).toBe(1);
    expect(hits[0]?.score).toBeGreaterThan(0.9);
  });
});