import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { SupportChannel } from "@era365/database";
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
import { buildEpisodeProblemsByOrganization } from "./support-memory-episode";
import { normalizeLocale } from "./support.types";

/** Matches `vector(384)` in migration `20261226153000_agent_memory_pgvector`. */
const EMBEDDING_DIMENSIONS = 384;

function channelToGuard(channel: SupportChannel): GuardContext["channel"] {
  if (channel === "WHATSAPP") return "WHATSAPP";
  if (channel === "TELEGRAM") return "TELEGRAM";
  return "IN_APP";
}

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

  async writeClosedItemEpisodes(input: {
    itemId: string;
    outcome: "RESOLVED" | "REJECTED";
    actorUserId: string;
  }): Promise<void> {
    const links = await this.prisma.supportItemLink.findMany({
      where: { itemId: input.itemId },
      include: {
        conversation: {
          select: {
            id: true,
            organizationId: true,
            channel: true,
            locale: true,
            externalThreadId: true,
          },
        },
        message: { select: { body: true } },
      },
    });
    const problems = buildEpisodeProblemsByOrganization(
      links.map((link) => ({
        organizationId: link.conversation.organizationId,
        messageBody: link.message.body,
      })),
    );
    for (const [organizationId, problem] of problems) {
      const sampleLink =
        links.find((l) => l.conversation.organizationId === organizationId) ?? links[0];
      if (!sampleLink) continue;
      const conv = sampleLink.conversation;
      const ctx: GuardContext = {
        surface: "SUPPORT",
        organizationId,
        actor: { kind: "STAFF", userId: input.actorUserId },
        channel: channelToGuard(conv.channel),
        locale: normalizeLocale(conv.locale) as GuardContext["locale"],
        conversationId: conv.id,
        requestId: randomUUID(),
        conversationRecipientId: conv.externalThreadId ?? undefined,
      };
      try {
        await this.writer.writeEpisode(ctx, {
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