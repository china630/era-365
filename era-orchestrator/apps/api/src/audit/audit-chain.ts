import { computeAuditHash, type AuditHashPayload } from "@era/satellite-kit/security/audit-hash";
import { getSecret } from "@era/satellite-kit/secrets";

export type OrchestratorAuditInput = {
  organizationId?: string | null;
  userId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  oldValues?: unknown;
  newValues?: unknown;
  changes?: unknown;
  clientIp?: string | null;
  userAgent?: string | null;
  createdAt?: Date;
};

type AuditDb = {
  auditLog: {
    // Prisma's generated args are wider than this helper's call.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    findFirst: (args: any) => Promise<{ hash: string | null } | null>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    create: (args: any) => Promise<unknown>;
  };
};

let warned = false;

export function currentAuditHashSecret(): string {
  const explicit = getSecret("AUDIT_HASH_SECRET").trim();
  if (explicit) return explicit;
  if (!warned) {
    warned = true;
    // eslint-disable-next-line no-console
    console.warn(
      "[audit-chain] AUDIT_HASH_SECRET is not set; using audit-hash-dev-only.",
    );
  }
  return "audit-hash-dev-only";
}

/** Append one audit_logs row hashed with the current secret. Does not rewrite older rows. */
export async function createChainedAuditLog(
  db: AuditDb,
  input: OrchestratorAuditInput,
  secret = currentAuditHashSecret(),
): Promise<void> {
  const createdAt = input.createdAt ?? new Date();
  const organizationId = input.organizationId ?? null;
  const previous = await db.auditLog.findFirst({
    where: { organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { hash: true },
  });
  const payload: AuditHashPayload = {
    organizationId,
    userId: input.userId ?? null,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    oldValues: input.oldValues ?? null,
    newValues: input.newValues ?? null,
    changes: input.changes ?? null,
    clientIp: input.clientIp ?? null,
    userAgent: input.userAgent ?? null,
    createdAt,
    prevHash: previous?.hash ?? null,
  };
  await db.auditLog.create({
    data: {
      organizationId,
      userId: input.userId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      oldValues: input.oldValues === undefined ? undefined : (input.oldValues as object),
      newValues: input.newValues === undefined ? undefined : (input.newValues as object),
      changes: input.changes === undefined ? undefined : (input.changes as object),
      clientIp: input.clientIp ?? null,
      userAgent: input.userAgent ?? null,
      hash: computeAuditHash(payload, secret),
      createdAt,
    },
  });
}
