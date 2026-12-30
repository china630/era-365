import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createFiscalSaleQueueDrainContext, runWithSatelliteTenant } from "@era/satellite-kit";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { fetchHotelPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { prisma } from "@/lib/prisma";
import { applyHotelFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

export function ensureHotelFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) => applyHotelFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startHotelFiscalSaleQueueBackgroundDrain(): void {
  ensureHotelFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain({
    drainContext: {
      ...createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: fetchHotelPoolOrganizationIds,
      }),
      runInOrganization: (organizationId, fn) =>
        runWithSatelliteTenant({ organizationId }, async () => await fn()),
    },
  });
  drainStarted = true;
}