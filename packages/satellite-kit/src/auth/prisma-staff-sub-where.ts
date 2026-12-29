/** Match JWT `sub` to satellite staff row (ADR §4.1 transition: PK or `controlPlaneUserId`). */
export function prismaStaffUserSubOrControlPlane(sub: string) {
  const id = sub.trim();
  return { OR: [{ id }, { controlPlaneUserId: id }] };
}

/**
 * Post-migration lookup when satellite `User.id` equals orchestrator UUID.
 * Do not use for session/JWT resolution until that satellite's prod SQL migration
 * is applied and `controlPlaneUserId` OR fallback is removed (see scripts/unified-auth/README.md).
 */
export function staffUserWhereBySessionSub(sub: string) {
  return { id: sub.trim() };
}