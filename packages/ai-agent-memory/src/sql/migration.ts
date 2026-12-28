/**
 * Orchestrator DB migration for agent memory tables.
 * Applied via Prisma migrate folder:
 * `era-orchestrator/packages/database/prisma/migrations/20261226153000_agent_memory_pgvector/migration.sql`
 *
 * pgvector: `CREATE EXTENSION` is attempted only when the extension is listed in
 * `pg_available_extensions`; vector-typed columns are added in a follow-up DO block so
 * CI Postgres without pgvector still applies the migration (`embedding_data` fallback).
 */
export const AGENT_MEMORY_MIGRATION_ID = "20261226153000_agent_memory_pgvector";