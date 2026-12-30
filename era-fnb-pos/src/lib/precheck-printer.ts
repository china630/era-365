import { prisma } from "@/lib/prisma";

/** True when outlet has an active desktop print route for guest precheck slips. */
export async function outletPrecheckPrinterConfigured(
  organizationId: string,
  outletId: string,
): Promise<boolean> {
  const route = await prisma.fnbPrintRoute.findFirst({
    where: {
      organizationId,
      outletId,
      documentType: "PRECHECK",
    },
    select: { printerId: true },
  });
  if (route?.printerId) return true;
  const binding = await prisma.fnbPrinterBinding.findFirst({
    where: { organizationId, outletId },
    select: { printerId: true },
  });
  return Boolean(binding?.printerId);
}