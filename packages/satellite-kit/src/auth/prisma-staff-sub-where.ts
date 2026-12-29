/** Match JWT `sub` to satellite `User.id` (orchestrator UUID per unified-auth ADR §4.1). */
export function prismaStaffUserSubOrControlPlane(sub: string) {
  const id = sub.trim();
  return { OR: [{ id }] as const };
}

/** Prisma `where` clause: staff row primary key equals session `sub`. */
export function staffUserWhereBySessionSub(sub: string) {
  return { id: sub.trim() };
}