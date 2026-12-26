import type { ActorKind, GuardChannel, GuardContext, GuardSurface } from "@era/ai-guardrails";

export type MemoryKind = "WORKING" | "SEMANTIC" | "EPISODIC" | "PROCEDURAL";

export type MemoryRecordStatus = "ACTIVE" | "RETIRED" | "INVALIDATED";

export type EpisodeSourceType =
  | "SUPPORT_CONVERSATION"
  | "SUPPORT_ITEM"
  | "CRM_LEAD"
  | "CRM_CONVERSATION";

export type EpisodeOutcome = "RESOLVED" | "WON" | "LOST" | string;

/** Hard scope boundary for every memory SQL query (ADR §5.3.2). */
export interface MemoryScope {
  organizationId: string | null;
  surface: GuardSurface;
  channel?: GuardChannel;
  actorKind?: ActorKind;
  entityId?: string;
}

export interface MemoryBudget {
  /** Max characters for all memory fragments in one model turn (~30% of prompt budget). */
  maxChars: number;
  episodicMax?: number;
  semanticMax?: number;
}

export interface MemoryQuery {
  text: string;
  kinds?: MemoryKind[];
  scenarioCode?: string;
  outcomeFilter?: EpisodeOutcome[];
}

export interface SemanticMemoryWrite {
  sourcePath: string;
  title: string;
  content: string;
  contentHash: string;
  version: number;
}

export interface EpisodicMemoryWrite {
  sourceType: EpisodeSourceType;
  sourceId: string;
  problem: string;
  actions: string;
  outcome: EpisodeOutcome;
  expiresAt?: Date | null;
}

export interface ProceduralMemoryWrite {
  scenarioCode: string;
  stepsJson: unknown;
  allowedActions: string[];
  version: number;
  approvedBy: string;
}

export interface SemanticMemoryRecord {
  id: string;
  organizationId: string | null;
  surface: GuardSurface;
  sourcePath: string;
  title: string;
  contentRedacted: string;
  contentHash: string;
  version: number;
  status: MemoryRecordStatus;
  updatedAt: Date;
}

export interface EpisodicMemoryRecord {
  id: string;
  organizationId: string;
  surface: GuardSurface;
  sourceType: EpisodeSourceType;
  sourceId: string;
  problemRedacted: string;
  actionsRedacted: string;
  outcome: EpisodeOutcome;
  piiScrubVersion: string;
  createdAt: Date;
  expiresAt: Date | null;
}

export interface ProceduralMemoryRecord {
  id: string;
  organizationId: string | null;
  surface: GuardSurface;
  scenarioCode: string;
  stepsJson: unknown;
  allowedActions: string[];
  version: number;
  status: MemoryRecordStatus;
  approvedBy: string;
  updatedAt: Date;
}

export interface RetrievedMemoryFragment {
  kind: MemoryKind;
  id: string;
  text: string;
  score: number;
  organizationId: string | null;
  surface: GuardSurface;
  meta?: Record<string, string | number | boolean | null>;
}

export type MemoryOperation = "READ" | "WRITE" | "UPDATE" | "INVALIDATE" | "PRUNE" | "FORGET";

export interface MemoryAccessAuditEvent {
  code: "AI_GUARD_MEMORY_ACCESS";
  organizationId: string | null;
  surface: GuardSurface;
  memoryKind: MemoryKind;
  operation: MemoryOperation;
  fragmentCount: number;
  requestId: string;
  vectorMode: "pgvector" | "fallback";
}

export interface MemoryAuditSink {
  record(event: MemoryAccessAuditEvent): void | Promise<void>;
}

export interface EmbeddingProvider {
  readonly modelId: string;
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
}

export interface MemoryStoreCapabilities {
  pgvectorAvailable: boolean;
  embeddingDimensions: number;
}

export interface MemorySearchOptions {
  limit: number;
  queryEmbedding?: number[];
  queryText?: string;
  keywords?: string[];
  outcomeFilter?: EpisodeOutcome[];
  now?: Date;
}

export interface VectorMemoryStore {
  probeCapabilities(): Promise<MemoryStoreCapabilities>;

  upsertSemantic(
    scope: MemoryScope,
    record: SemanticMemoryWrite,
    embedding: number[] | null,
    piiScrubVersion: string,
  ): Promise<SemanticMemoryRecord>;

  retireSemanticByHash(scope: MemoryScope, contentHash: string): Promise<number>;

  upsertEpisode(
    scope: MemoryScope,
    record: EpisodicMemoryWrite,
    embedding: number[] | null,
    piiScrubVersion: string,
  ): Promise<EpisodicMemoryRecord>;

  invalidateEpisode(scope: MemoryScope, sourceType: EpisodeSourceType, sourceId: string): Promise<number>;

  upsertSop(scope: MemoryScope, record: ProceduralMemoryWrite): Promise<ProceduralMemoryRecord>;

  getActiveSop(scope: MemoryScope, scenarioCode: string): Promise<ProceduralMemoryRecord | null>;

  searchSemantic(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]>;

  searchEpisodic(
    scope: MemoryScope,
    options: MemorySearchOptions,
  ): Promise<RetrievedMemoryFragment[]>;

  pruneExpired(
    scope: MemoryScope,
    before: Date,
  ): Promise<{ episodes: number; working: number }>;
}

export type MemoryReaderCtx = GuardContext;

export interface MemoryWriterDeps {
  store: VectorMemoryStore;
  embeddings: EmbeddingProvider;
  audit?: MemoryAuditSink;
  piiScrubVersion?: string;
}