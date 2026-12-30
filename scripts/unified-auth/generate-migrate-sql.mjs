#!/usr/bin/env node
/**
 * Generate migrate-*-user-ids.sql and *-dryrun.sql from Prisma schemas.
 * Run: node scripts/unified-auth/generate-migrate-sql.mjs
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SATELLITES } from "./migrate-config.mjs";
import { writeAllMigrations } from "./migrate-sql-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "scripts/unified-auth");

writeAllMigrations(ROOT, OUT, SATELLITES);
console.log("skipped finance SQL generation (see scripts/unified-auth/README.md)");