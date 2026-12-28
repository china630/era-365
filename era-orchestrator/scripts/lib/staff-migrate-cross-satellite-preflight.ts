export type PendingStaffAliasClaim = {
  satelliteKey: string;
  satelliteUserId: string;
  organizationId: string;
  kind: "LOGIN" | "PHONE";
  normalizedValue: string;
  /** Resolved orchestrator user; null when migrate will create a new user. */
  orchestratorUserId: string | null;
};

export function detectCrossSatelliteStaffAliasConflicts(
  claims: PendingStaffAliasClaim[],
): string[] {
  const conflicts: string[] = [];
  const seen = new Map<string, PendingStaffAliasClaim>();
  for (const claim of claims) {
    const aliasKey = `${claim.organizationId}|${claim.kind}|${claim.normalizedValue}`;
    const prior = seen.get(aliasKey);
    if (!prior) {
      seen.set(aliasKey, claim);
      continue;
    }
    const priorUser = prior.orchestratorUserId;
    const nextUser = claim.orchestratorUserId;
    if (priorUser && nextUser && priorUser === nextUser) continue;
    conflicts.push(
      `cross-satellite alias clash ${aliasKey}: ${prior.satelliteKey}/${prior.satelliteUserId} (orch ${priorUser ?? "new"}) vs ${claim.satelliteKey}/${claim.satelliteUserId} (orch ${nextUser ?? "new"})`,
    );
  }
  return conflicts;
}