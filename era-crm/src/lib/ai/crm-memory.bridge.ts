import { randomUUID } from "node:crypto";
import {
  MemoryReader,
  MemoryWriter,
  PgVectorMemoryStore,
  createHashEmbeddingProvider,
  type MemoryAuditSink,
  type MemoryBudget,
  type RetrievedMemoryFragment,
} from "@era/ai-agent-memory";
import type { GuardContext, GuardLocale } from "@era/ai-guardrails";
import { recordAudit } from "@/lib/satellite-audit";
import { channelToGuard } from "./crm-guardrails.bridge";
import { getCrmPgPool } from "./crm-pg-pool";

const EMBEDDING_DIMENSIONS = 384;

export class CrmMemoryBridge {
  private readonly reader: MemoryReader;
  private readonly writer: MemoryWriter;

  constructor(store?: PgVectorMemoryStore) {
    const pool = getCrmPgPool();
    const vectorStore =
      store ??
      new PgVectorMemoryStore(pool as never, {
        embeddingDimensions: EMBEDDING_DIMENSIONS,
      });
    const embeddings = createHashEmbeddingProvider(EMBEDDING_DIMENSIONS);
    const audit: MemoryAuditSink = {
      record: (event) => this.recordAudit(event),
    };
    this.reader = new MemoryReader({ store: vectorStore, embeddings, audit });
    this.writer = new MemoryWriter({ store: vectorStore, embeddings, audit });
  }

  async retrieveFragments(
    ctx: GuardContext,
    queryText: string,
    scenarioCode: string,
  ): Promise<string[]> {
    if (!ctx.organizationId) return [];
    const budget: MemoryBudget = {
      maxChars: 6_000,
      semanticMax: 3,
      episodicMax: 3,
    };
    const hits = await this.reader.retrieve(
      ctx,
      {
        text: queryText,
        kinds: ["PROCEDURAL", "SEMANTIC", "EPISODIC"],
        scenarioCode,
      },
      budget,
    );
    return hits.map((h) => h.text);
  }

  async writeEpisode(
    ctx: GuardContext,
    write: {
      sourceType: "CRM_LEAD" | "CRM_CONVERSATION";
      sourceId: string;
      problem: string;
      actions: string;
      outcome: "WON" | "LOST" | "RESOLVED";
    },
  ): Promise<void> {
    await this.writer.writeEpisode(ctx, write);
  }

  /** Test-only: expose reader for isolation specs with injected store. */
  testReader(): MemoryReader {
    return this.reader;
  }

  testWriter(): MemoryWriter {
    return this.writer;
  }

  buildGuardContext(input: {
    organizationId: string;
    conversationId: string;
    channel: string;
    locale: GuardLocale;
    staffUserId: string;
    externalChatId?: string;
  }): GuardContext {
    return {
      surface: "CRM",
      organizationId: input.organizationId,
      actor: { kind: "STAFF", userId: input.staffUserId },
      channel: channelToGuard(input.channel),
      locale: input.locale,
      conversationId: input.conversationId,
      requestId: randomUUID(),
      conversationRecipientId: input.externalChatId,
    };
  }

  private async recordAudit(event: Parameters<MemoryAuditSink["record"]>[0]): Promise<void> {
    try {
      await recordAudit(
        { userId: null },
        "crm_ai_memory",
        event.requestId,
        event.code,
        {
          organizationId: event.organizationId,
          surface: event.surface,
          memoryKind: event.memoryKind,
          operation: event.operation,
          fragmentCount: event.fragmentCount,
          requestId: event.requestId,
          vectorMode: event.vectorMode,
        },
      );
    } catch {
      /* non-fatal */
    }
  }
}

let defaultBridge: CrmMemoryBridge | null = null;

export function getCrmMemoryBridge(): CrmMemoryBridge {
  if (!defaultBridge) defaultBridge = new CrmMemoryBridge();
  return defaultBridge;
}

export function resetCrmMemoryBridgeForTests(): void {
  defaultBridge = null;
}

export type { RetrievedMemoryFragment };