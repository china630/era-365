import { prisma } from "@/lib/prisma";
import { outletAllowsTill } from "@/lib/outlet-capabilities";

export type DesktopCatalogScope =
  | { kind: "outlet"; outletId: string }
  | { kind: "organization" };

/**
 * Bound devices: their outlet only.
 * Unbound + single till outlet: that outlet (single-outlet tenants).
 * Unbound + multiple till outlets: full org catalog (desktop 0.1.5 without device outlet).
 */
export async function resolveDesktopCatalogScope(
  organizationId: string,
  deviceOutletId: string | null,
): Promise<DesktopCatalogScope> {
  if (deviceOutletId) {
    return { kind: "outlet", outletId: deviceOutletId };
  }
  const outlets = await prisma.outlet.findMany({
    where: { organizationId, active: true },
    orderBy: { code: "asc" },
  });
  const tillOutlets = outlets.filter((o) => outletAllowsTill(o));
  if (tillOutlets.length === 1) {
    return { kind: "outlet", outletId: tillOutlets[0].id };
  }
  return { kind: "organization" };
}