import { randomUUID } from "node:crypto";
import { cosineSimilarity, keywordScore } from "../ranking";
import type {
  EpisodicMemoryRecord,
  EpisodicMemoryWrite,
  EpisodeSourceType,
  MemoryScope,
  MemorySearchOptions,
  MemoryStoreCapabilities,
  ProceduralMemoryRecord,
  ProceduralMemoryWrite,
  RetrievedMemoryFragment,
  SemanticMemoryRecord,
  SemanticMemoryWrite,
  VectorMemoryStore,
} from "../types";
import { assertTenantMemoryScope, scopeMatchesRecord } from "../scope";

type StoredSemantic = SemanticMemoryRecord & { embedding: number[] | null };
type StoredEpisode = EpisodicMemoryRecord & { embedding: number[] | null };

export class InMemoryVectorMemoryStore implements VectorMemoryStore {
  private semantic: StoredSemantic[] = [];
  private episodes: StoredEpisode[] = [];
  private sops: ProceduralMemoryRecord[] = [];
  private readonly dimensions: number;
  private pgvectorAvailable: boolean;

  constructor(options?: { dimensions?: number; pgvectorAvailable?: boolean }) {
    this.dimensions = options?.dimensions ?? 32;
    this.pgvectorAvailable = options?.pgvectorAvailable ?? false;
  }

  async probeCapabilities(): Promise<MemoryStoreCapabilities> {
    return {
      pgvectorAvailable: this.pgvectorAvailable,
      embeddingDimensions: this.dimensions,
    };
  }

  setPgvectorAvailable(value: boolean): void {
    this.pgvectorAvailable = value;
  }

  async upsertSemantic(
    scope: MemoryScope,
    record: SemanticMemoryWrite,
    embedding: number[] | null,
    piiScrubVersion: string,
  ): Promise<SemanticMemoryRecord> {
    const contentRedacted = record.content;
    const existingIdx = this.semantic.findIndex(
      (s) =>
        s.contentHash === record.contentHash &&
        s.surface === scope.surface &&
        s.organizationId === scope.organizationId,
    );
    const now = new Date();
    const row: StoredSemantic = {
      id: existingIdx >= 0 ? this.semantic[existingIdx]!.id : randomUUID(),
      organizationId: scope.organizationId,
      surface: scope.surface,
      sourcePath: record.sourcePath,
      title: record.title,
      contentRedacted,
      contentHash: record.contentHash,
      version: record.version,
      status: "ACTIVE",
      updatedAt: now,
      embedding,
    };
    if (existingIdx >= 0) {
      this.semantic[existingIdx] = row;
    } else {
      this.semantic.push(row);
    }
    void piiScrubVersion;
    return stripEmbedding(row);
  }

  async retireSemanticByHash(scope: MemoryScope, contentHash: string): Promise<number> {
    let count = 0;
    for (const row of this.semantic) {
      if (
        row.contentHash === contentHash &&
        scopeMatchesRecord(scope, row.organizationId, row.surface)
      ) {
        row.status = "RETIRED";
        count += 1;
      }
    }
    return count;
  }

  async upsertEpisode(
    scope: MemoryScope,
    record: EpisodicMemoryWrite,
    embedding: number[] | null,
    piiScrubVersion: string,
  ): Promise<EpisodicMemoryRecord> {
    assertTenantMemoryScope(scope, "writeEpisode");
    const now = new Date();
    const row: StoredEpisode = {
      id: randomUUID(),
      organizationId: scope.organizationId,
      surface: scope.surface,
      sourceType: record.sourceType,
      sourceId: record.sourceId,
      problemRedacted: record.problem,
      actionsRedacted: record.actions,
      outcome: record.outcome,
      piiScrubVersion,
      createdAt: now,
      expiresAt: record.expiresAt ?? null,
      embedding,
    };
    this.episodes = this.episodes.filter(
      (e) =>
        !(
          e.sourceType === record.sourceType &&
          e.sourceId === record.sourceId &&
          e.organizationId === scope.organizationId &&
          e.surface === scope.surface
        ),
    );
    this.episodes.push(row);
    return stripEpisodeEmbedding(row);
  }

  async invalidateEpisode(
    scope: MemoryScope,
    sourceType: EpisodeSourceType,
    sourceId: string,
  ): Promise<number> {
    assertTenantMemoryScope(scope, "invalidateEpisode");
    let count = 0;
    for (const row of this.episodes) {
      if (
        row.sourceType === sourceType &&
        row.sourceId === sourceId &&
        row.organizationId === scope.organizationId &&
        row.surface === scope.surface
      ) {
        row.outcome = "INVALIDATED";
        count += 1;
      }
    }
    return count;
  }

  async upsertSop(scope: MemoryScope, record: ProceduralMemoryWrite): Promise<ProceduralMemoryRecord> {
    if (!record.approvedBy) {
      throw new Error("SOP requires approvedBy");
    }
    const now = new Date();
    const row: ProceduralMemoryRecord = {
      id: randomUUID(),
      organizationId: scope.organizationId,
      surface: scope.surface,
      scenarioCode: record.scenarioCode,
      stepsJson: record.stepsJson,
      allowedActions: record.allowedActions,
      version: record.version,
      status: "ACTIVE",
      approvedBy: record.approvedBy,
      updatedAt: now,
    };
    for (const existing of this.sops) {
      if (
        existing.scenarioCode === record.scenarioCode &&
        existing.surface === scope.surface &&
        existing.organizationId === scope.organizationId
      ) {
        existing.status = "RETIRED";
      }
    }
    this.sops.push(row);
    return row;
  }

  async getActiveSop(scope: MemoryScope, scenarioCode: string): Promise<ProceduralMemoryRecord | null> {
    const matches = this.sops.filter(
      (s) =>
        s.scenarioCode === scenarioCode &&
        s.status === "ACTIVE" &&
        s.surface === scope.surface &&
        s.organizationId === scope.organizationId &&
        s.approvedBy,
    );
    if (matches.length === 0) {
      return null;
    }
    return matches.sort((a, b) => b.version - a.version)[0]!;
  }

  async searchSemantic(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]> {
    const now = options.now ?? new Date();
    const keywords = options.keywords ?? [];
    const queryVec = options.queryEmbedding ?? [];
    const rows = this.semantic.filter(
      (s) =>
        s.status === "ACTIVE" &&
        scopeMatchesRecord(scope, s.organizationId, s.surface),
    );
    const scored = rows.map((row) => {
      const sim =
        queryVec.length > 0 && row.embedding
          ? cosineSimilarity(queryVec, row.embedding)
          : keywordScore(`${row.title} ${row.contentRedacted}`, keywords);
      return {
        kind: "SEMANTIC" as const,
        id: row.id,
        text: `${row.title}: ${row.contentRedacted}`,
        score: sim,
        organizationId: row.organizationId,
        surface: row.surface,
        meta: { updatedAtMs: row.updatedAt.getTime() },
      };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, options.limit);
  }

  async searchEpisodic(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]> {
    assertTenantMemoryScope(scope, "searchEpisodic");
    const now = options.now ?? new Date();
    const queryVec = options.queryEmbedding ?? [];
    const keywords = options.keywords ?? [];
    const rows = this.episodes.filter((e) => {
      if (e.organizationId !== scope.organizationId || e.surface !== scope.surface) {
        return false;
      }
      if (e.expiresAt && e.expiresAt.getTime() <= now.getTime()) {
        return false;
      }
      if (options.outcomeFilter && options.outcomeFilter.length > 0) {
        return options.outcomeFilter.includes(e.outcome);
      }
      return e.outcome !== "INVALIDATED";
    });
    const scored = rows.map((row) => {
      const body = `Problem: ${row.problemRedacted}\nActions: ${row.actionsRedacted}\nOutcome: ${row.outcome}`;
      const sim =
        queryVec.length > 0 && row.embedding
          ? cosineSimilarity(queryVec, row.embedding)
          : keywordScore(body, keywords);
      return {
        kind: "EPISODIC" as const,
        id: row.id,
        text: body,
        score: sim,
        organizationId: row.organizationId,
        surface: row.surface,
        meta: { updatedAtMs: row.createdAt.getTime() },
      };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, Math.min(3, options.limit));
  }

  async pruneExpired(
    scope: MemoryScope,
    before: Date,
  ): Promise<{ episodes: number; working: number }> {
    assertTenantMemoryScope(scope, "pruneExpired");
    const beforeTime = before.getTime();
    const kept: StoredEpisode[] = [];
    let episodes = 0;
    for (const row of this.episodes) {
      const inScope =
        row.organizationId === scope.organizationId && row.surface === scope.surface;
      if (inScope && row.expiresAt && row.expiresAt.getTime() <= beforeTime) {
        episodes += 1;
      } else {
        kept.push(row);
      }
    }
    this.episodes = kept;
    return { episodes, working: 0 };
  }
}

function stripEmbedding(row: StoredSemantic): SemanticMemoryRecord {
  const { embedding: _e, ...rest } = row;
  return rest;
}

function stripEpisodeEmbedding(row: StoredEpisode): EpisodicMemoryRecord {
  const { embedding: _e, ...rest } = row;
  return rest;
}