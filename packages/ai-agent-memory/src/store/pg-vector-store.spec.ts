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
      if (sql.includes("information_schema.columns")) {
        return { rows: [{ n: 0 }], rowCount: 1 };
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

  it("reports pgvector unavailable when extension exists but embedding columns are missing", async () => {
    const store = new PgVectorMemoryStore(
      mockPool({
        pg_extension: () => ({ rows: [{ exists: true }] }),
        information_schema: () => ({ rows: [{ n: 0 }] }),
      }),
      { embeddingDimensions: 32 },
    );
    const caps = await store.probeCapabilities();
    expect(caps.pgvectorAvailable).toBe(false);
  });

  it("uses embedding_data insert path when pgvector is not ready", async () => {
    const sqlLog: string[] = [];
    const store = new PgVectorMemoryStore(
      mockPool({
        pg_extension: () => ({ rows: [{ exists: true }] }),
        information_schema: () => ({ rows: [{ n: 1 }] }),
        "INSERT INTO agent_memory_semantic": (sql) => {
          sqlLog.push(sql);
          return { rows: [], rowCount: 1 };
        },
        agent_memory_semantic: () => ({
          rows: [
            {
              id: "s1",
              organization_id: null,
              surface: "SUPPORT",
              source_path: "docs/faq.md",
              title: "T",
              content_redacted: "body",
              content_hash: "h1",
              version: 1,
              status: "ACTIVE",
              updated_at: new Date(),
            },
          ],
        }),
      }),
      { embeddingDimensions: 3 },
    );
    await store.upsertSemantic(
      { organizationId: null, surface: "SUPPORT" },
      {
        sourcePath: "docs/faq.md",
        title: "T",
        content: "body",
        contentHash: "h1",
        version: 1,
      },
      [0.1, 0.2, 0.3],
      "v1",
    );
    expect(sqlLog.some((s) => s.includes("embedding_data") && !s.includes("::vector"))).toBe(true);
  });

  it("falls back to array similarity when vector search fails", async () => {
    const store = new PgVectorMemoryStore(
      mockPool({
        pg_extension: () => ({ rows: [{ exists: true }] }),
        information_schema: () => ({ rows: [{ n: 2 }] }),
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

  it("applies outcomeFilter in episodic SQL fallback search", async () => {
    let capturedParams: unknown[] | undefined;
    const store = new PgVectorMemoryStore(
      mockPool({
        agent_memory_episode: (sql, params) => {
          capturedParams = params;
          return {
            rows: [
              {
                id: "e1",
                organization_id: scope.organizationId,
                surface: "SUPPORT",
                problem_redacted: "p",
                actions_redacted: "a",
                outcome: "WON",
                created_at: new Date(),
                embedding_data: [1],
              },
            ],
          };
        },
      }),
      { embeddingDimensions: 1 },
    );
    const hits = await store.searchEpisodic(scope, {
      limit: 3,
      queryText: "p",
      outcomeFilter: ["WON"],
    });
    expect(capturedParams?.some((p) => Array.isArray(p) && p[0] === "WON")).toBe(true);
    expect(hits.length).toBe(1);
    expect(hits[0]?.text).toContain("Outcome: WON");
  });
});