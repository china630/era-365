import { prisma } from "@/lib/prisma";

/** Resolve a real Fnb printer + relay for PRECHECK jobs (PR 3). */
export async function resolvePrecheckPrinter(input: {
  organizationId: string;
  outletId: string;
  deviceId?: string | null;
}): Promise<{ fnbPrinterId: string | null; relayDeviceId: string | null }> {
  const binding = input.deviceId
    ? await prisma.fnbPrinterBinding.findUnique({
        where: { deviceId: input.deviceId },
        include: { printer: true },
      })
    : null;
  if (binding?.printer?.active) {
    return {
      fnbPrinterId: binding.printerId,
      relayDeviceId: binding.printer.printRelayDeviceId,
    };
  }
  const route = await prisma.fnbPrintRoute.findFirst({
    where: {
      organizationId: input.organizationId,
      outletId: input.outletId,
      documentType: "PRECHECK",
    },
    include: { printer: true },
  });
  if (route?.printer?.active) {
    return {
      fnbPrinterId: route.printerId,
      relayDeviceId: route.printer.printRelayDeviceId,
    };
  }
  const printer = await prisma.fnbPrinter.findFirst({
    where: { organizationId: input.organizationId, outletId: input.outletId, active: true },
    orderBy: { createdAt: "asc" },
  });
  if (!printer) return { fnbPrinterId: null, relayDeviceId: null };
  return { fnbPrinterId: printer.id, relayDeviceId: printer.printRelayDeviceId };
}