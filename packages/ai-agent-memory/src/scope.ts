import type { MemoryScope } from "./types";

export class MemoryScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MemoryScopeError";
  }
}

/** Tenant episodic/semantic reads require a bound organization (ADR §5.2.3, §10.3). */
export function assertTenantMemoryScope(scope: MemoryScope, operation: string): asserts scope is MemoryScope & {
  organizationId: string;
} {
  if (scope.organizationId == null || scope.organizationId.trim() === "") {
    throw new MemoryScopeError(`Memory ${operation} rejected: organizationId is required for tenant memory`);
  }
}

export function scopeFromGuardContext(
  ctx: {
    organizationId: string | null;
    surface: MemoryScope["surface"];
    channel: MemoryScope["channel"];
    actor: { kind: MemoryScope["actorKind"] };
  },
  entityId?: string,
): MemoryScope {
  return {
    organizationId: ctx.organizationId,
    surface: ctx.surface,
    channel: ctx.channel,
    actorKind: ctx.actor.kind,
    entityId,
  };
}

export function scopeMatchesRecord(
  scope: MemoryScope,
  recordOrg: string | null,
  recordSurface: MemoryScope["surface"],
): boolean {
  if (scope.surface !== recordSurface) {
    return false;
  }
  if (scope.organizationId == null) {
    return recordOrg == null;
  }
  return recordOrg === scope.organizationId;
}