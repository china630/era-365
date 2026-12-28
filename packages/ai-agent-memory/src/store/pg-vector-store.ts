import { randomUUID } from "node:crypto";
import type { Pool, QueryResultRow } from "pg";
import { cosineSimilarity, keywordScore } from "../ranking";
import { assertTenantMemoryScope } from "../scope";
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

export interface PgVectorMemoryStoreOptions {
  embeddingDimensions: number;
  /** When schema was applied without pgvector, searches use embedding_data arrays in SQL. */
}

export class PgVectorMemoryStore implements VectorMemoryStore {
  private capabilities: MemoryStoreCapabilities | null = null;

  constructor(
    private readonly pool: Pool,
    private readonly options: PgVectorMemoryStoreOptions,
  ) {}

  async probeCapabilities(): Promise<MemoryStoreCapabilities> {
    if (this.capabilities) {
      return this.capabilities;
    }
    let pgvectorAvailable = false;
    try {
      const res = await this.pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
          SELECT 1 FROM pg_extension WHERE extname = 'vector'
        ) AS exists`,
      );
      const extensionInstalled = Boolean(res.rows[0]?.exists);
      if (extensionInstalled) {
        const colRes = await this.pool.query<{ n: number }>(
          `SELECT COUNT(*)::int AS n
           FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name IN ('agent_memory_semantic', 'agent_memory_episode')
             AND column_name = 'embedding'`,
        );
        pgvectorAvailable = (colRes.rows[0]?.n ?? 0) >= 2;
      }
    } catch {
      pgvectorAvailable = false;
    }
    this.capabilities = {
      pgvectorAvailable,
      embeddingDimensions: this.options.embeddingDimensions,
    };
    return this.capabilities;
  }

  /** Test hook: force capability re-probe after schema changes. */
  resetCapabilityCache(): void {
    this.capabilities = null;
  }

  private async vectorMode(): Promise<"pgvector" | "fallback"> {
    const cap = await this.probeCapabilities();
    return cap.pgvectorAvailable ? "pgvector" : "fallback";
  }

  async upsertSemantic(
    scope: MemoryScope,
    record: SemanticMemoryWrite,
    embedding: number[] | null,
    piiScrubVersion: string,
  ): Promise<SemanticMemoryRecord> {
    const id = randomUUID();
    const now = new Date();
    const mode = await this.vectorMode();
    void piiScrubVersion;
    if (mode === "pgvector" && embedding) {
      await this.pool.query(
        `INSERT INTO agent_memory_semantic (
          id, organization_id, surface, source_path, title, content_redacted,
          content_hash, version, status, updated_at, embedding, embedding_data, pii_scrub_version
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9, $10::vector, $11, $12
        )
        ON CONFLICT (organization_id, surface, content_hash)
        DO UPDATE SET
          title = EXCLUDED.title,
          content_redacted = EXCLUDED.content_redacted,
          version = EXCLUDED.version,
          status = 'ACTIVE',
          updated_at = EXCLUDED.updated_at,
          embedding = EXCLUDED.embedding,
          embedding_data = EXCLUDED.embedding_data,
          pii_scrub_version = EXCLUDED.pii_scrub_version`,
        [
          id,
          scope.organizationId,
          scope.surface,
          record.sourcePath,
          record.title,
          record.content,
          record.contentHash,
          record.version,
          now,
          vectorLiteral(embedding),
          embedding,
          piiScrubVersion,
        ],
      );
    } else {
      await this.pool.query(
        `INSERT INTO agent_memory_semantic (
          id, organization_id, surface, source_path, title, content_redacted,
          content_hash, version, status, updated_at, embedding_data, pii_scrub_version
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9, $10, $11
        )
        ON CONFLICT (organization_id, surface, content_hash)
        DO UPDATE SET
          title = EXCLUDED.title,
          content_redacted = EXCLUDED.content_redacted,
          version = EXCLUDED.version,
          status = 'ACTIVE',
          updated_at = EXCLUDED.updated_at,
          embedding_data = EXCLUDED.embedding_data,
          pii_scrub_version = EXCLUDED.pii_scrub_version`,
        [
          id,
          scope.organizationId,
          scope.surface,
          record.sourcePath,
          record.title,
          record.content,
          record.contentHash,
          record.version,
          now,
          embedding ?? [],
          piiScrubVersion,
        ],
      );
    }
    const row = await this.fetchSemanticByHash(scope, record.contentHash);
    return row!;
  }

  private async fetchSemanticByHash(
    scope: MemoryScope,
    contentHash: string,
  ): Promise<SemanticMemoryRecord | null> {
    const res = await this.pool.query<SemanticRow>(
      `SELECT id, organization_id, surface, source_path, title, content_redacted,
              content_hash, version, status, updated_at
       FROM agent_memory_semantic
       WHERE content_hash = $1
         AND surface = $2
         AND organization_id IS NOT DISTINCT FROM $3
       LIMIT 1`,
      [contentHash, scope.surface, scope.organizationId],
    );
    const row = res.rows[0];
    return row ? mapSemantic(row) : null;
  }

  async retireSemanticByHash(scope: MemoryScope, contentHash: string): Promise<number> {
    const res = await this.pool.query(
      `UPDATE agent_memory_semantic
       SET status = 'RETIRED', updated_at = NOW()
       WHERE content_hash = $1
         AND surface = $2
         AND organization_id IS NOT DISTINCT FROM $3
         AND status = 'ACTIVE'`,
      [contentHash, scope.surface, scope.organizationId],
    );
    return res.rowCount ?? 0;
  }

  async upsertEpisode(
    scope: MemoryScope,
    record: EpisodicMemoryWrite,
    embedding: number[] | null,
    piiScrubVersion: string,
  ): Promise<EpisodicMemoryRecord> {
    assertTenantMemoryScope(scope, "writeEpisode");
    const id = randomUUID();
    const now = new Date();
    const mode = await this.vectorMode();
    await this.pool.query(
      `DELETE FROM agent_memory_episode
       WHERE organization_id = $1
         AND surface = $2
         AND source_type = $3
         AND source_id = $4`,
      [scope.organizationId, scope.surface, record.sourceType, record.sourceId],
    );
    if (mode === "pgvector" && embedding) {
      await this.pool.query(
        `INSERT INTO agent_memory_episode (
          id, organization_id, surface, source_type, source_id,
          problem_redacted, actions_redacted, outcome, embedding, embedding_data,
          pii_scrub_version, created_at, expires_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9::vector, $10, $11, $12, $13
        )`,
        [
          id,
          scope.organizationId,
          scope.surface,
          record.sourceType,
          record.sourceId,
          record.problem,
          record.actions,
          record.outcome,
          vectorLiteral(embedding),
          embedding,
          piiScrubVersion,
          now,
          record.expiresAt ?? null,
        ],
      );
    } else {
      await this.pool.query(
        `INSERT INTO agent_memory_episode (
          id, organization_id, surface, source_type, source_id,
          problem_redacted, actions_redacted, outcome, embedding_data,
          pii_scrub_version, created_at, expires_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
        )`,
        [
          id,
          scope.organizationId,
          scope.surface,
          record.sourceType,
          record.sourceId,
          record.problem,
          record.actions,
          record.outcome,
          embedding ?? [],
          piiScrubVersion,
          now,
          record.expiresAt ?? null,
        ],
      );
    }
    return {
      id,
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
    };
  }

  async invalidateEpisode(
    scope: MemoryScope,
    sourceType: EpisodeSourceType,
    sourceId: string,
  ): Promise<number> {
    assertTenantMemoryScope(scope, "invalidateEpisode");
    const res = await this.pool.query(
      `UPDATE agent_memory_episode
       SET outcome = 'INVALIDATED'
       WHERE organization_id = $1
         AND surface = $2
         AND source_type = $3
         AND source_id = $4`,
      [scope.organizationId, scope.surface, sourceType, sourceId],
    );
    return res.rowCount ?? 0;
  }

  async upsertSop(scope: MemoryScope, record: ProceduralMemoryWrite): Promise<ProceduralMemoryRecord> {
    if (!record.approvedBy) {
      throw new Error("SOP requires approvedBy");
    }
    const id = randomUUID();
    const now = new Date();
    await this.pool.query(
      `UPDATE agent_memory_sop
       SET status = 'RETIRED', updated_at = NOW()
       WHERE scenario_code = $1
         AND surface = $2
         AND organization_id IS NOT DISTINCT FROM $3
         AND status = 'ACTIVE'`,
      [record.scenarioCode, scope.surface, scope.organizationId],
    );
    await this.pool.query(
      `INSERT INTO agent_memory_sop (
        id, organization_id, surface, scenario_code, steps_json, allowed_actions,
        version, status, approved_by, updated_at
      ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, 'ACTIVE', $8, $9)`,
      [
        id,
        scope.organizationId,
        scope.surface,
        record.scenarioCode,
        JSON.stringify(record.stepsJson),
        record.allowedActions,
        record.version,
        record.approvedBy,
        now,
      ],
    );
    return {
      id,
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
  }

  async getActiveSop(scope: MemoryScope, scenarioCode: string): Promise<ProceduralMemoryRecord | null> {
    const res = await this.pool.query<SopRow>(
      `SELECT id, organization_id, surface, scenario_code, steps_json, allowed_actions,
              version, status, approved_by, updated_at
       FROM agent_memory_sop
       WHERE scenario_code = $1
         AND surface = $2
         AND organization_id IS NOT DISTINCT FROM $3
         AND status = 'ACTIVE'
         AND approved_by IS NOT NULL
       ORDER BY version DESC
       LIMIT 1`,
      [scenarioCode, scope.surface, scope.organizationId],
    );
    const row = res.rows[0];
    return row ? mapSop(row) : null;
  }

  async searchSemantic(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]> {
    const mode = await this.vectorMode();
    const limit = options.limit;
    if (mode === "pgvector" && options.queryEmbedding?.length) {
      try {
        const res = await this.pool.query<SemanticSearchRow>(
          `SELECT id, organization_id, surface, title, content_redacted, updated_at,
                  1 - (embedding <=> $4::vector) AS similarity
           FROM agent_memory_semantic
           WHERE status = 'ACTIVE'
             AND surface = $1
             AND organization_id IS NOT DISTINCT FROM $2
             AND embedding IS NOT NULL
           ORDER BY embedding <=> $4::vector
           LIMIT $3`,
          [scope.surface, scope.organizationId, limit, vectorLiteral(options.queryEmbedding)],
        );
        return res.rows.map((row) => ({
          kind: "SEMANTIC",
          id: row.id,
          text: `${row.title}: ${row.content_redacted}`,
          score: Number(row.similarity),
          organizationId: row.organization_id,
          surface: row.surface as MemoryScope["surface"],
          meta: { updatedAtMs: new Date(row.updated_at).getTime() },
        }));
      } catch {
        this.capabilities = {
          pgvectorAvailable: false,
          embeddingDimensions: this.options.embeddingDimensions,
        };
      }
    }
    return this.fallbackSemanticSearch(scope, options);
  }

  async searchEpisodic(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]> {
    assertTenantMemoryScope(scope, "searchEpisodic");
    const mode = await this.vectorMode();
    const limit = Math.min(3, options.limit);
    const now = options.now ?? new Date();
    const outcomeClause =
      options.outcomeFilter && options.outcomeFilter.length > 0
        ? ` AND outcome = ANY($6::text[])`
        : "";
    if (mode === "pgvector" && options.queryEmbedding?.length) {
      try {
        const res = await this.pool.query<EpisodicSearchRow>(
          `SELECT id, organization_id, surface, problem_redacted, actions_redacted, outcome,
                  created_at,
                  1 - (embedding <=> $5::vector) AS similarity
           FROM agent_memory_episode
           WHERE organization_id = $1
             AND surface = $2
             AND (expires_at IS NULL OR expires_at > $3)
             AND outcome <> 'INVALIDATED'
             AND embedding IS NOT NULL${outcomeClause}
           ORDER BY embedding <=> $5::vector
           LIMIT $4`,
          [
            scope.organizationId,
            scope.surface,
            now,
            limit,
            vectorLiteral(options.queryEmbedding),
            ...(options.outcomeFilter?.length ? [options.outcomeFilter] : []),
          ],
        );
        return res.rows.map((row) => ({
          kind: "EPISODIC",
          id: row.id,
          text: `Problem: ${row.problem_redacted}\nActions: ${row.actions_redacted}\nOutcome: ${row.outcome}`,
          score: Number(row.similarity),
          organizationId: row.organization_id,
          surface: row.surface as MemoryScope["surface"],
          meta: { updatedAtMs: new Date(row.created_at).getTime() },
        }));
      } catch {
        this.capabilities = {
          pgvectorAvailable: false,
          embeddingDimensions: this.options.embeddingDimensions,
        };
      }
    }
    return this.fallbackEpisodicSearch(scope, options);
  }

  private async fallbackSemanticSearch(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]> {
    const res = await this.pool.query<SemanticRow & { embedding_data: number[] | null }>(
      `SELECT id, organization_id, surface, title, content_redacted, updated_at, embedding_data
       FROM agent_memory_semantic
       WHERE status = 'ACTIVE'
         AND surface = $1
         AND organization_id IS NOT DISTINCT FROM $2`,
      [scope.surface, scope.organizationId],
    );
    const keywords = tokenize(options.keywords?.join(" ") ?? options.queryText ?? "");
    const queryVec = options.queryEmbedding ?? [];
    const scored = res.rows.map((row) => {
      const text = `${row.title}: ${row.content_redacted}`;
      const sim =
        queryVec.length > 0 && row.embedding_data
          ? cosineSimilarity(queryVec, row.embedding_data)
          : keywordScore(text, keywords);
      return {
        kind: "SEMANTIC" as const,
        id: row.id,
        text,
        score: sim,
        organizationId: row.organization_id,
        surface: row.surface as MemoryScope["surface"],
        meta: { updatedAtMs: new Date(row.updated_at).getTime() },
      };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, options.limit);
  }

  private async fallbackEpisodicSearch(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]> {
    const now = options.now ?? new Date();
    const outcomeClause =
      options.outcomeFilter && options.outcomeFilter.length > 0
        ? ` AND outcome = ANY($4::text[])`
        : "";
    const res = await this.pool.query<EpisodicRow & { embedding_data: number[] | null }>(
      `SELECT id, organization_id, surface, problem_redacted, actions_redacted, outcome,
              created_at, embedding_data
       FROM agent_memory_episode
       WHERE organization_id = $1
         AND surface = $2
         AND (expires_at IS NULL OR expires_at > $3)
         AND outcome <> 'INVALIDATED'${outcomeClause}`,
      [
        scope.organizationId!,
        scope.surface,
        now,
        ...(options.outcomeFilter?.length ? [options.outcomeFilter] : []),
      ],
    );
    const keywords = tokenize(options.keywords?.join(" ") ?? options.queryText ?? "");
    const queryVec = options.queryEmbedding ?? [];
    const scored = res.rows.map((row) => {
      const text = `Problem: ${row.problem_redacted}\nActions: ${row.actions_redacted}\nOutcome: ${row.outcome}`;
      const sim =
        queryVec.length > 0 && row.embedding_data
          ? cosineSimilarity(queryVec, row.embedding_data)
          : keywordScore(text, keywords);
      return {
        kind: "EPISODIC" as const,
        id: row.id,
        text,
        score: sim,
        organizationId: row.organization_id,
        surface: row.surface as MemoryScope["surface"],
        meta: { updatedAtMs: new Date(row.created_at).getTime() },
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
    const episodeRes = await this.pool.query(
      `DELETE FROM agent_memory_episode
       WHERE organization_id = $1
         AND surface = $2
         AND expires_at IS NOT NULL
         AND expires_at <= $3`,
      [scope.organizationId, scope.surface, before],
    );
    let working = 0;
    try {
      const taskRes = await this.pool.query(
        `DELETE FROM agent_task_state
         WHERE organization_id = $1
           AND surface = $2
           AND expires_at IS NOT NULL
           AND expires_at <= $3`,
        [scope.organizationId, scope.surface, before],
      );
      working = taskRes.rowCount ?? 0;
    } catch {
      working = 0;
    }
    return { episodes: episodeRes.rowCount ?? 0, working };
  }
}

function vectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length > 2);
}

type SemanticRow = QueryResultRow & {
  id: string;
  organization_id: string | null;
  surface: string;
  source_path: string;
  title: string;
  content_redacted: string;
  content_hash: string;
  version: number;
  status: string;
  updated_at: Date | string;
};

type EpisodicRow = QueryResultRow & {
  id: string;
  organization_id: string;
  surface: string;
  problem_redacted: string;
  actions_redacted: string;
  outcome: string;
  created_at: Date | string;
};

type SopRow = QueryResultRow & {
  id: string;
  organization_id: string | null;
  surface: string;
  scenario_code: string;
  steps_json: unknown;
  allowed_actions: string[];
  version: number;
  status: string;
  approved_by: string;
  updated_at: Date | string;
};

type SemanticSearchRow = QueryResultRow & {
  id: string;
  organization_id: string | null;
  surface: string;
  title: string;
  content_redacted: string;
  updated_at: Date | string;
  similarity: number;
};

type EpisodicSearchRow = QueryResultRow & {
  id: string;
  organization_id: string;
  surface: string;
  problem_redacted: string;
  actions_redacted: string;
  outcome: string;
  created_at: Date | string;
  similarity: number;
};

function mapSemantic(row: SemanticRow): SemanticMemoryRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    surface: row.surface as MemoryScope["surface"],
    sourcePath: row.source_path,
    title: row.title,
    contentRedacted: row.content_redacted,
    contentHash: row.content_hash,
    version: row.version,
    status: row.status as SemanticMemoryRecord["status"],
    updatedAt: new Date(row.updated_at),
  };
}

function mapSop(row: SopRow): ProceduralMemoryRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    surface: row.surface as MemoryScope["surface"],
    scenarioCode: row.scenario_code,
    stepsJson: row.steps_json,
    allowedActions: row.allowed_actions,
    version: row.version,
    status: row.status as ProceduralMemoryRecord["status"],
    approvedBy: row.approved_by,
    updatedAt: new Date(row.updated_at),
  };
}
