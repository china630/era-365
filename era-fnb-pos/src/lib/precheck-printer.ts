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
 * Web precheck response `printerConfigured`: true only when this request queued relay delivery on the job.
 * Until PR #256 wires relay on web createPrintJob, this stays false so the browser print page opens.
 */
export function webPrecheckPrinterConfiguredFromJob(job: {
  relayDeviceId?: string | null;
  relayStatus?: string | null;
}): boolean {
  const relay = job.relayDeviceId?.trim();
  return Boolean(relay && job.relayStatus?.trim());
}

/** @deprecated use webPrecheckPrinterConfiguredFromJob for web; outlet helper is not web printerConfigured */
export const outletPrecheckPrinterConfigured = outletPrecheckHasRelayDelivery;