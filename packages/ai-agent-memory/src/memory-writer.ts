import {
  MemoryScopeError,
  assertTenantMemoryScope,
  scopeFromGuardContext,
} from "./scope";
import {
  DEFAULT_PII_SCRUB_VERSION,
  assertNoRawPiiPatterns,
  redactJsonForMemoryStorage,
  redactStringListForMemoryStorage,
  redactTextForMemoryStorage,
} from "./redact";
import type {
  EpisodicMemoryWrite,
  MemoryReaderCtx,
  MemoryWriterDeps,
  ProceduralMemoryWrite,
  SemanticMemoryWrite,
} from "./types";

export class MemoryWriter {
  constructor(private readonly deps: MemoryWriterDeps) {}

  async writeSemantic(
    ctx: MemoryReaderCtx,
    write: SemanticMemoryWrite,
  ): Promise<void> {
    const scope = scopeFromGuardContext(ctx);
    const titleRedacted = redactTextForMemoryStorage(write.title);
    const sourcePathRedacted = redactTextForMemoryStorage(write.sourcePath);
    const contentRedacted = redactTextForMemoryStorage(write.content);
    assertNoRawPiiPatterns(titleRedacted);
    assertNoRawPiiPatterns(sourcePathRedacted);
    assertNoRawPiiPatterns(contentRedacted);
    const embedding = await this.safeEmbed(`${titleRedacted}\n${contentRedacted}`);
    const piiVersion = this.deps.piiScrubVersion ?? DEFAULT_PII_SCRUB_VERSION;
    await this.deps.store.upsertSemantic(
      scope,
      {
        ...write,
        title: titleRedacted,
        sourcePath: sourcePathRedacted,
        content: contentRedacted,
      },
      embedding,
      piiVersion,
    );
    await this.auditWrite(ctx, "SEMANTIC", "WRITE", 1);
  }

  async writeEpisode(ctx: MemoryReaderCtx, write: EpisodicMemoryWrite): Promise<void> {
    const scope = scopeFromGuardContext(ctx);
    assertTenantMemoryScope(scope, "writeEpisode");
    if (!write.outcome || write.outcome === "INVALIDATED") {
      throw new MemoryScopeError("Episodic memory requires a closed-case outcome");
    }
    const problemRedacted = redactTextForMemoryStorage(write.problem);
    const actionsRedacted = redactTextForMemoryStorage(write.actions);
    const outcomeRedacted = redactTextForMemoryStorage(write.outcome);
    assertNoRawPiiPatterns(problemRedacted);
    assertNoRawPiiPatterns(actionsRedacted);
    assertNoRawPiiPatterns(outcomeRedacted);
    const embedding = await this.safeEmbed(`${problemRedacted}\n${actionsRedacted}`);
    const piiVersion = this.deps.piiScrubVersion ?? DEFAULT_PII_SCRUB_VERSION;
    await this.deps.store.upsertEpisode(
      scope,
      {
        ...write,
        problem: problemRedacted,
        actions: actionsRedacted,
        outcome: outcomeRedacted,
      },
      embedding,
      piiVersion,
    );
    await this.auditWrite(ctx, "EPISODIC", "WRITE", 1);
  }

  async writeSop(ctx: MemoryReaderCtx, write: ProceduralMemoryWrite): Promise<void> {
    if (!write.approvedBy?.trim()) {
      throw new MemoryScopeError("Procedural memory requires approvedBy");
    }
    const scope = scopeFromGuardContext(ctx);
    const scenarioCodeRedacted = redactTextForMemoryStorage(write.scenarioCode);
    const approvedByRedacted = redactTextForMemoryStorage(write.approvedBy);
    assertNoRawPiiPatterns(scenarioCodeRedacted);
    assertNoRawPiiPatterns(approvedByRedacted);
    const stepsJson = redactJsonForMemoryStorage(write.stepsJson);
    const allowedActions = redactStringListForMemoryStorage(write.allowedActions);
    await this.deps.store.upsertSop(scope, {
      ...write,
      scenarioCode: scenarioCodeRedacted,
      approvedBy: approvedByRedacted,
      stepsJson,
      allowedActions,
    });
    await this.auditWrite(ctx, "PROCEDURAL", "WRITE", 1);
  }

  async forgetEpisode(
    ctx: MemoryReaderCtx,
    sourceType: EpisodicMemoryWrite["sourceType"],
    sourceId: string,
  ): Promise<number> {
    const scope = scopeFromGuardContext(ctx);
    assertTenantMemoryScope(scope, "forgetEpisode");
    const count = await this.deps.store.invalidateEpisode(scope, sourceType, sourceId);
    await this.auditWrite(ctx, "EPISODIC", "FORGET", count);
    return count;
  }

  async pruneExpired(
    ctx: MemoryReaderCtx,
    before: Date,
  ): Promise<{ episodes: number; working: number }> {
    const scope = scopeFromGuardContext(ctx);
    assertTenantMemoryScope(scope, "pruneExpired");
    return this.deps.store.pruneExpired(scope, before);
  }

  private async safeEmbed(text: string): Promise<number[] | null> {
    try {
      return await this.deps.embeddings.embed(text);
    } catch {
      return null;
    }
  }

  private async auditWrite(
    ctx: MemoryReaderCtx,
    memoryKind: "SEMANTIC" | "EPISODIC" | "PROCEDURAL",
    operation: "WRITE" | "FORGET",
    fragmentCount: number,
  ): Promise<void> {
    const caps = await this.deps.store.probeCapabilities();
    await this.deps.audit?.record({
      code: "AI_GUARD_MEMORY_ACCESS",
      organizationId: ctx.organizationId,
      surface: ctx.surface,
      memoryKind,
      operation,
      fragmentCount,
      requestId: ctx.requestId,
      vectorMode: caps.pgvectorAvailable ? "pgvector" : "fallback",
    });
  }
}