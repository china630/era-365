-- CRM agent memory (ADR ai-agent-memory-shared.md) + org AI policy JSON on CrmOrgSettings.
-- organization_id uses TEXT to match CRM cuid tenancy keys.

ALTER TABLE "CrmOrgSettings"
  ADD COLUMN IF NOT EXISTS "ai_guardrails_json" TEXT NOT NULL DEFAULT '{}';

ALTER TABLE "CrmOrgSettings"
  ADD COLUMN IF NOT EXISTS "commercial_policy_json" TEXT NOT NULL DEFAULT '{}';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    BEGIN
      CREATE EXTENSION IF NOT EXISTS vector;
    EXCEPTION
      WHEN OTHERS THEN
        RAISE NOTICE 'agent_memory: could not create pgvector extension: %', SQLERRM;
    END;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "agent_task_state" (
  "id" UUID NOT NULL,
  "organization_id" TEXT,
  "surface" TEXT NOT NULL,
  "conversation_id" TEXT NOT NULL,
  "state_json" JSONB NOT NULL,
  "sop_id" UUID,
  "sop_step" INTEGER,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6),
  CONSTRAINT "agent_task_state_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "agent_task_state_org_surface_conv_idx"
  ON "agent_task_state"("organization_id", "surface", "conversation_id");

CREATE INDEX IF NOT EXISTS "agent_task_state_expires_at_idx"
  ON "agent_task_state"("expires_at");

CREATE TABLE IF NOT EXISTS "agent_memory_semantic" (
  "id" UUID NOT NULL,
  "organization_id" TEXT,
  "surface" TEXT NOT NULL,
  "source_path" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content_redacted" TEXT NOT NULL,
  "content_hash" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "pii_scrub_version" TEXT NOT NULL DEFAULT '2026-12-26',
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "embedding_data" DOUBLE PRECISION[] NOT NULL DEFAULT '{}',
  CONSTRAINT "agent_memory_semantic_pkey" PRIMARY KEY ("id")
);

DROP INDEX IF EXISTS "agent_memory_semantic_org_surface_hash_key";
CREATE UNIQUE INDEX "agent_memory_semantic_org_surface_hash_key"
  ON "agent_memory_semantic"("organization_id", "surface", "content_hash") NULLS NOT DISTINCT;

CREATE INDEX IF NOT EXISTS "agent_memory_semantic_org_surface_status_idx"
  ON "agent_memory_semantic"("organization_id", "surface", "status");

CREATE TABLE IF NOT EXISTS "agent_memory_episode" (
  "id" UUID NOT NULL,
  "organization_id" TEXT NOT NULL,
  "surface" TEXT NOT NULL,
  "source_type" TEXT NOT NULL,
  "source_id" TEXT NOT NULL,
  "problem_redacted" TEXT NOT NULL,
  "actions_redacted" TEXT NOT NULL,
  "outcome" TEXT NOT NULL,
  "pii_scrub_version" TEXT NOT NULL DEFAULT '2026-12-26',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6),
  "embedding_data" DOUBLE PRECISION[] NOT NULL DEFAULT '{}',
  CONSTRAINT "agent_memory_episode_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "agent_memory_episode_org_surface_outcome_idx"
  ON "agent_memory_episode"("organization_id", "surface", "outcome");

CREATE INDEX IF NOT EXISTS "agent_memory_episode_org_surface_source_idx"
  ON "agent_memory_episode"("organization_id", "surface", "source_type", "source_id");

CREATE INDEX IF NOT EXISTS "agent_memory_episode_expires_at_idx"
  ON "agent_memory_episode"("expires_at");

CREATE TABLE IF NOT EXISTS "agent_memory_sop" (
  "id" UUID NOT NULL,
  "organization_id" TEXT,
  "surface" TEXT NOT NULL,
  "scenario_code" TEXT NOT NULL,
  "steps_json" JSONB NOT NULL,
  "allowed_actions" TEXT[] NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "approved_by" TEXT,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_memory_sop_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "agent_memory_sop_org_surface_scenario_status_idx"
  ON "agent_memory_sop"("organization_id", "surface", "scenario_code", "status");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
  BEGIN
    ALTER TABLE "agent_memory_semantic"
      ADD COLUMN IF NOT EXISTS "embedding" vector(384);
    ALTER TABLE "agent_memory_episode"
      ADD COLUMN IF NOT EXISTS "embedding" vector(384);
    CREATE INDEX IF NOT EXISTS "agent_memory_semantic_embedding_hnsw_idx"
      ON "agent_memory_semantic"
      USING hnsw ("embedding" vector_cosine_ops);
    CREATE INDEX IF NOT EXISTS "agent_memory_episode_embedding_hnsw_idx"
      ON "agent_memory_episode"
      USING hnsw ("embedding" vector_cosine_ops);
  EXCEPTION
    WHEN OTHERS THEN
      RAISE NOTICE 'agent_memory: vector columns/index skipped: %', SQLERRM;
  END;
  END IF;
END $$;