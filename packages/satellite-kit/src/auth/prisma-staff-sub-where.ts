const ORCH_USER_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Match JWT `sub` (Orchestrator UUID or legacy local cuid) to a staff `User` row. */
export function prismaStaffUserSubOrControlPlane(sub: string) {
  const id = sub.trim();
  const or: Array<{ controlPlaneUserId: string } | { id: string }> = [
    { id },
  ];
  if (ORCH_USER_UUID_RE.test(id)) {
    or.unshift({ controlPlaneUserId: id });
  }
  return { OR: or } as const;
}