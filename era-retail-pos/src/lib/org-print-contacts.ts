/**
 * CP-ORG-PROFILE-01 Track C — receipt chrome from orch orgProfile + outlet overlay.
 */
import {
  getCachedOrgProfile,
  resolvePrintContacts,
  type OutletContactOverlay,
} from "@era/satellite-kit";
import { outletToPrintOverlay } from "@/lib/org-print-overlay";

export { outletToPrintOverlay };

export type RetailReceiptChrome = ReturnType<typeof resolvePrintContacts> & {
  hasOrgProfile: boolean;
};

export function resolveRetailPrintContacts(
  outlet?: OutletContactOverlay | null,
  organizationId?: string | null,
): RetailReceiptChrome {
  const orgId = organizationId?.trim() || null;
  const snap = orgId ? getCachedOrgProfile(orgId) : getCachedOrgProfile();
  return {
    ...resolvePrintContacts({ org: snap, outlet: outlet ?? null }),
    hasOrgProfile: Boolean(snap),
  };
}
