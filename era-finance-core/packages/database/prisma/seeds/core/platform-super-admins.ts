import type { SeedContext } from "../_engine/upsert";
import {
  resolveUpsertModeFromArgv,
  upsertPlatformSuperAdmins,
} from "../../lib/platform/upsert-platform-super-admins";

/**
 * Platform super-admins: `lib/platform/upsert-platform-super-admins`.
 * Default: create-only / preserve passwords. Reset only with argv `--reset-password`
 * (and `--i-know-this-resets-prod` in production).
 */
export async function seedPlatformSuperAdmins(ctx: SeedContext): Promise<void> {
  if (ctx.dryRun) return;
  const mode = resolveUpsertModeFromArgv();
  await upsertPlatformSuperAdmins(ctx.prisma, mode);
}
