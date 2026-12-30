import { prisma } from "@/lib/prisma";

/**
 * True when outlet wiring could deliver precheck via an active printer relay (desktop / future web).
 * Does not mean the current web POST actually queued relay delivery.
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

/**
 * Web precheck `printerConfigured`: true only when this PrintJob is queued for relay delivery (PR #256).
 * Browser print opens when false (no relay device or no relay_status on the job).
 */
export function webPrecheckPrinterConfiguredFromJob(job: {
  relayDeviceId?: string | null;
  relayStatus?: string | null;
}): boolean {
  const relay = job.relayDeviceId?.trim();
  const relayStatus = job.relayStatus?.trim();
  return Boolean(relay && relayStatus);
}

/** @deprecated use webPrecheckPrinterConfiguredFromJob for web; outlet helper is not web printerConfigured */
export const outletPrecheckPrinterConfigured = outletPrecheckHasRelayDelivery;