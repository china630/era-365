import type { KitchenDeliveryMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fnbKitchenOn } from "@/lib/fnb-edition";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";

export type ResolvedKitchenDelivery = KitchenDeliveryMode;

export async function outletHasKitchenPrinter(outletId: string): Promise<boolean> {
  const count = await prisma.fnbPrinter.count({
    where: { outletId, active: true },
  });
  return count > 0;
}

export async function orgHasKitchenModule(organizationId: string): Promise<boolean> {
  try {
  const profile = await getFnbOrgProfile(organizationId);
    return fnbKitchenOn({ edition: profile.edition, activeModules: profile.activeModules });
  } catch {
    return true;
  }
}

/** Infer default mode when admin has not chosen yet (spec §23.3.1a). */
export async function inferDefaultKitchenDeliveryMode(input: {
  organizationId: string;
  outletId: string;
  capTill: boolean;
}): Promise<ResolvedKitchenDelivery> {
  const [hasPrinter, hasKds] = await Promise.all([
    outletHasKitchenPrinter(input.outletId),
    orgHasKitchenModule(input.organizationId),
  ]);
  if (hasKds && hasPrinter) return "BOTH";
  if (hasKds) return "SCREEN";
  if (hasPrinter) return "PRINT";
  return "UNSET";
}

export async function resolveOutletKitchenDeliveryMode(input: {
  organizationId: string;
  outletId: string;
  capTill: boolean;
  stored: KitchenDeliveryMode;
}): Promise<ResolvedKitchenDelivery> {
  if (input.stored !== "UNSET") return input.stored;
  return inferDefaultKitchenDeliveryMode(input);
}

export { deliveryModeUsesPrint, deliveryModeUsesScreen } from "@/lib/kitchen-delivery-mode.pure";