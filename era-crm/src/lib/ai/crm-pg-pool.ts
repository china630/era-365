import type { Pool } from "pg";

let pool: Pool | null = null;

/** Lazy PG pool for `@era/ai-agent-memory` SQL (same DATABASE_URL as Prisma). */
export function getCrmPgPool(): Pool {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required for CRM agent memory");
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool: PgPool } = require("pg") as typeof import("pg");
  pool = new PgPool({ connectionString: url, max: 4 });
  return pool;
}

/** Test hook */
export function resetCrmPgPoolForTests(): void {
  void pool?.end().catch(() => undefined);
  pool = null;
}