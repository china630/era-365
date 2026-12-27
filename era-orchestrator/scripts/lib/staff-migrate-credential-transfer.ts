import type { PrismaClient } from "@era365/database";
import {
  addStaffPasswordCredential,
  recordStaffCredentialTransferLabel,
} from "../../apps/api/src/auth/staff-password-registry";

export async function transferSatellitePasswordToOrchestrator(
  orch: PrismaClient,
  input: {
    userId: string;
    row: { id: string; passwordHash: string };
    satelliteKey: string;
    dryRun: boolean;
  },
): Promise<{ passwordConflicts: number; conflicts: string[] }> {
  const conflicts: string[] = [];
  const satelliteHash = input.row.passwordHash.trim();
  const label = `satellite:${input.satelliteKey}:${input.row.id}`;

  const existing = await orch.user.findUnique({
    where: { id: input.userId },
    select: { passwordHash: true },
  });
  if (!existing) {
    return { passwordConflicts: 0, conflicts };
  }

  const primary = existing.passwordHash?.trim() ?? "";

  const priorTransfer = await orch.userStaffPasswordCredential.findFirst({
    where: { userId: input.userId, label },
    orderBy: { createdAt: "desc" },
    select: { id: true, passwordHash: true, revokedAt: true },
  });

  if (priorTransfer) {
    if (primary && primary !== satelliteHash) {
      conflicts.push(
        `password:one-time-transfer-done user=${input.userId} satellite=${input.row.id} orch-primary authoritative`,
      );
    }
    return { passwordConflicts: 0, conflicts };
  }

  const revokedSameHash = await orch.userStaffPasswordCredential.findFirst({
    where: {
      userId: input.userId,
      passwordHash: satelliteHash,
      revokedAt: { not: null },
    },
    select: { id: true },
  });
  if (revokedSameHash) {
    conflicts.push(
      `password:revoked-hash-not-restored user=${input.userId} satellite=${input.row.id}`,
    );
    return { passwordConflicts: 0, conflicts };
  }

  if (!primary || primary === "sso:no-password") {
    if (!input.dryRun) {
      await orch.user.update({
        where: { id: input.userId },
        data: { passwordHash: satelliteHash },
      });
      await recordStaffCredentialTransferLabel(orch as never, {
        userId: input.userId,
        passwordHash: satelliteHash,
        label,
      });
    }
    return { passwordConflicts: 0, conflicts };
  }

  if (primary === satelliteHash) {
    if (!input.dryRun) {
      await recordStaffCredentialTransferLabel(orch as never, {
        userId: input.userId,
        passwordHash: satelliteHash,
        label,
      });
    }
    return { passwordConflicts: 0, conflicts };
  }

  if (!input.dryRun) {
    await addStaffPasswordCredential(orch as never, {
      userId: input.userId,
      passwordHash: satelliteHash,
      label,
    });
  }
  conflicts.push(
    `password:user=${input.userId} satellite=${input.row.id} preserved as alternate credential`,
  );
  return { passwordConflicts: 1, conflicts };
}