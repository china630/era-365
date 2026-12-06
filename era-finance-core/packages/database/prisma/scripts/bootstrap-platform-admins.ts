/**
 * Upsert platform super-admins into era_finance (legacy auth / data-plane support).
 * Usage: DATABASE_URL=... npx tsx prisma/scripts/bootstrap-platform-admins.ts
 *   [--reset-password] [--i-know-this-resets-prod]
 * Default: create-only / preserve existing passwordHash.
 */
import { createPrismaClient, closePrismaPool } from "../prisma-client";
import {
  resolveUpsertModeFromArgv,
  upsertPlatformSuperAdmins,
} from "../lib/platform/upsert-platform-super-admins";

async function main() {
  const mode = resolveUpsertModeFromArgv();
  const prisma = createPrismaClient();
  try {
    await upsertPlatformSuperAdmins(prisma, mode);
    process.stdout.write(
      `[finance bootstrap] platform super-admins upserted (mode=${mode})\n`,
    );
  } finally {
    await prisma.$disconnect();
    await closePrismaPool();
  }
}

main().catch((e) => {
  process.stderr.write(`${e}\n`);
  process.exit(1);
});
