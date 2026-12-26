import { Injectable, Logger } from "@nestjs/common";
import {
  MemoryReader,
  MemoryWriter,
  PgVectorMemoryStore,
  createHashEmbeddingProvider,
  type MemoryAuditSink,
  type MemoryBudget,
  type RetrievedMemoryFragment,
} from "@era/ai-agent-memory";
import type { GuardContext } from "@era/ai-guardrails";
import { createChainedAuditLog } from "../audit/audit-chain";
import { PrismaService } from "../prisma/prisma.service";

const EMBEDDING_DIMENSIONS = 32;

export function supportScenarioCode(category: string): string {
  if (category === "CRITICAL_INCIDENT") return "SUPPORT_CRITICAL_INCIDENT";
  if (category === "BUG") return "SUPPORT_BUG_REPORT";
  if (category === "FEATURE") return "SUPPORT_FEATURE_REQUEST";
  return "SUPPORT_QUESTION_FAQ";
}

@Injectable()
export class SupportMemoryBridge {
  private readonly log = new Logger(SupportMemoryBridge.name);
  private readonly reader: MemoryReader;
  private readonly writer: MemoryWriter;

  constructor(private readonly prisma: PrismaService) {
    const pool = this.prisma.getPgPool();
    const store = new PgVectorMemoryStore(pool as never, {
      embeddingDimensions: EMBEDDING_DIMENSIONS,
    });
    const embeddings = createHashEmbeddingProvider(EMBEDDING_DIMENSIONS);
    const audit: MemoryAuditSink = {
      record: (event) => this.recordAudit(event),
    };
    this.reader = new MemoryReader({ store, embeddings, audit });
    this.writer = new MemoryWriter({ store, embeddings, audit });
  }

  async retrieveFragments(
    ctx: GuardContext,
    queryText: string,
    scenarioCode: string,
  ): Promise<string[]> {
    if (ctx.organizationId == null) {
      const platformHits = await this.readSemanticFragments(ctx, queryText);
      return platformHits.map((h) => h.text);
    }
    const budget: MemoryBudget = {
      maxChars: 6_000,
      semanticMax: 5,
      episodicMax: 3,
    };
    const kinds = ["PROCEDURAL", "SEMANTIC", "EPISODIC"] as const;
    const tenantHits = await this.reader.retrieve(
      ctx,
      { text: queryText, kinds: [...kinds], scenarioCode },
      budget,
    );
    const platformHits = await this.readSemanticFragments(ctx, queryText);
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const hit of [...tenantHits, ...platformHits] as RetrievedMemoryFragment[]) {
      if (seen.has(hit.id)) continue;
      seen.add(hit.id);
      merged.push(hit.text);
    }
    return merged;
  }

  async writeClosedSupportItem(input: {
    ctx: GuardContext;
    itemId: string;
    title: string;
    description: string;
    outcome: "RESOLVED" | "REJECTED";
  }): Promise<void> {
    if (!input.ctx.organizationId) {
      return;
    }
    const problem = `${input.title}\n${input.description}`.slice(0, 4000);
    try {
      await this.writer.writeEpisode(input.ctx, {
        sourceType: "SUPPORT_ITEM",
        sourceId: input.itemId,
        problem,
        actions: "Support tracker item closed",
        outcome: input.outcome === "REJECTED" ? "LOST" : "RESOLVED",
      });
    } catch (err) {
      this.log.warn(
        err instanceof Error ? err.message : "support memory episode write failed",
      );
    }
  }

  private async readSemanticFragments(
    ctx: GuardContext,
    queryText: string,
  ): Promise<RetrievedMemoryFragment[]> {
    const platformCtx: GuardContext = { ...ctx, organizationId: null };
    return this.reader.retrieve(
      platformCtx,
      { text: queryText, kinds: ["SEMANTIC"] },
      { maxChars: 4_000, semanticMax: 5 },
    );
  }

  private async recordAudit(event: Parameters<MemoryAuditSink["record"]>[0]): Promise<void> {
    try {
      await createChainedAuditLog(this.prisma, {
        organizationId: event.organizationId,
        userId: null,
        entityType: "support_ai_memory",
        entityId: event.requestId,
        action: event.code,
        newValues: {
          surface: event.surface,
          memoryKind: event.memoryKind,
          operation: event.operation,
          fragmentCount: event.fragmentCount,
          requestId: event.requestId,
          vectorMode: event.vectorMode,
        },
      });
    } catch (err) {
      this.log.warn(err instanceof Error ? err.message : "support memory audit failed");
    }
  }
}