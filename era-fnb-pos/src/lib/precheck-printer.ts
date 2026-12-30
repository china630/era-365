import { prisma } from "@/lib/prisma";

/**
 * True only when a precheck print job can be delivered through an active printer relay (hasRelay).
 * Until relay delivery is wired on web precheck, this stays false and the browser print page must open.
 */
export async function outletPrecheckHasRelayDelivery(
  organizationId: string,
  outletId: string,
): Promise<boolean> {
  const route = await prisma.fnbPrintRoute.findFirst({
    where: {
      organizationId,
      outletId,
      documentType: "PRECHECK",
    },
    include: {
      printer: {
        select: { active: true, printRelayDeviceId: true },
      },
    },
  });
  const relay = route?.printer?.printRelayDeviceId?.trim();
  return Boolean(route?.printer?.active && relay);
}

/** @deprecated use outletPrecheckHasRelayDelivery — `printerConfigured` means relay delivery (PR #256). */
export const outletPrecheckPrinterConfigured = outletPrecheckHasRelayDelivery;