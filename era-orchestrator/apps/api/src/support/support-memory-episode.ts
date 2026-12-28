/** Inputs for building tenant-scoped episodic memory from tracker links (no shared item.description). */
export type SupportItemEpisodeLink = {
  organizationId: string | null;
  messageBody: string;
};

/**
 * Builds one problem text per organization from that org's linked reporter messages only.
 * Never uses aggregate `support_items.description` (may belong to another tenant).
 */
export function buildEpisodeProblemsByOrganization(
  links: SupportItemEpisodeLink[],
): Map<string, string> {
  const bodiesByOrg = new Map<string, string[]>();
  for (const link of links) {
    const orgId = link.organizationId;
    if (!orgId?.trim()) continue;
    const body = link.messageBody.trim();
    if (!body) continue;
    const list = bodiesByOrg.get(orgId) ?? [];
    list.push(body);
    bodiesByOrg.set(orgId, list);
  }
  const result = new Map<string, string>();
  for (const [orgId, bodies] of bodiesByOrg) {
    result.set(orgId, bodies.join("\n").slice(0, 4000));
  }
  return result;
}