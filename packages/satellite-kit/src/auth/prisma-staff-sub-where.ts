/** Hex UUID shape Postgres accepts (includes non–RFC-4122 variant prod rows). */
export function isPostgresUuidString(value: string): boolean {
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
    value.trim(),
  );
}

/** Match JWT `sub` to satellite staff row (ADR §4.1 transition: PK or `controlPlaneUserId`). */
export function prismaStaffUserSubOrControlPlane(sub: string) {
  const id = sub.trim();
  const or: Array<{ id: string } | { controlPlaneUserId: string }> = [{ id }];
  if (isPostgresUuidString(id)) {
    or.push({ controlPlaneUserId: id });
  }
  return or.length === 1 ? { id } : { OR: or };
}

/** Flat OR branches for nesting inside a larger `where.OR` (e.g. login + email). */
export function prismaStaffUserSubOrControlPlaneOrBranches(sub: string) {
  const where = prismaStaffUserSubOrControlPlane(sub);
  if ("OR" in where && where.OR) return where.OR;
  return [where as { id: string }];
}

/**
 * Post-migration lookup when satellite `User.id` equals orchestrator UUID.
 * Do not use for session/JWT resolution until that satellite's prod SQL migration
 * is applied and `controlPlaneUserId` OR fallback is removed (see scripts/unified-auth/README.md).
 */
export function staffUserWhereBySessionSub(sub: string) {
  return { id: sub.trim() };
}