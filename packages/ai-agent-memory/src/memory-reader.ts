import { frameMemoryFragment } from "@era/ai-guardrails";
import { applyCharacterBudget, rankFragments } from "./ranking";
import { assertTenantMemoryScope, scopeFromGuardContext, scopeMatchesRecord } from "./scope";
import type {
  EmbeddingProvider,
  MemoryAuditSink,
  MemoryBudget,
  MemoryQuery,
  MemoryReaderCtx,
  RetrievedMemoryFragment,
  VectorMemoryStore,
} from "./types";

export interface MemoryReaderDeps {
  store: VectorMemoryStore;
  embeddings: EmbeddingProvider;
  audit?: MemoryAuditSink;
}

export class MemoryReader {
  constructor(private readonly deps: MemoryReaderDeps) {}

  async retrieve(
    ctx: MemoryReaderCtx,
    query: MemoryQuery,
    budget: MemoryBudget,
  ): Promise<RetrievedMemoryFragment[]> {
    const scope = scopeFromGuardContext(ctx);
    const kinds = query.kinds ?? ["PROCEDURAL", "SEMANTIC", "EPISODIC"];
    const needsTenant = kinds.includes("EPISODIC");
    if (needsTenant) {
      assertTenantMemoryScope(scope, "retrieve");
    }
    if (scope.organizationId == null && kinds.some((k) => k === "EPISODIC")) {
      return [];
    }

    const caps = await this.deps.store.probeCapabilities();
    const now = new Date();
    let queryEmbedding: number[] | undefined;
    try {
      queryEmbedding = await this.deps.embeddings.embed(query.text);
    } catch {
      queryEmbedding = undefined;
    }
    const searchBase = {
      limit: 12,
      queryEmbedding,
      queryText: query.text,
      keywords: tokenizeKeywords(query.text),
      now,
    };

    const fragments: RetrievedMemoryFragment[] = [];

    if (kinds.includes("PROCEDURAL") && query.scenarioCode) {
      const sop = await this.deps.store.getActiveSop(scope, query.scenarioCode);
      if (sop && sop.approvedBy) {
        fragments.push({
          kind: "PROCEDURAL",
          id: sop.id,
          text: JSON.stringify({ scenario: sop.scenarioCode, steps: sop.stepsJson }),
          score: 1,
          organizationId: sop.organizationId,
          surface: sop.surface,
          meta: { updatedAtMs: sop.updatedAt.getTime() },
        });
      }
    }

    if (kinds.includes("SEMANTIC")) {
      const semantic = await this.deps.store.searchSemantic(scope, {
        ...searchBase,
        limit: budget.semanticMax ?? 5,
      });
      fragments.push(...semantic);
    }

    if (kinds.includes("EPISODIC") && scope.organizationId) {
      const episodic = await this.deps.store.searchEpisodic(scope, {
        ...searchBase,
        limit: budget.episodicMax ?? 3,
        outcomeFilter: query.outcomeFilter,
      });
      fragments.push(...episodic);
    }

    const ranked = rankFragments(fragments, now);
    const tenantSafe = ranked.filter((f) =>
      scopeMatchesRecord(scope, f.organizationId, f.surface),
    );
    const framed = tenantSafe.map((f) => ({
      ...f,
      text: frameMemoryFragment(f.text),
    }));
    const withinBudget = applyCharacterBudget(framed, budget.maxChars);

    await this.deps.audit?.record({
      code: "AI_GUARD_MEMORY_ACCESS",
      organizationId: scope.organizationId,
      surface: scope.surface,
      memoryKind: kinds.length === 1 ? kinds[0]! : "SEMANTIC",
      operation: "READ",
      fragmentCount: withinBudget.length,
      requestId: ctx.requestId,
      vectorMode: caps.pgvectorAvailable ? "pgvector" : "fallback",
    });

    return withinBudget;
  }
}

function tokenizeKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length > 2);
}