/** Match JWT `sub` (Orchestrator UUID or legacy local cuid) to a staff `User` row. */
export function prismaStaffUserSubOrControlPlane(sub: string) {
  return {
    OR: [{ controlPlaneUserId: sub }, { id: sub }],
  } as const;
}