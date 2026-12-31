import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createFiscalSaleQueueDrainContext, runWithSatelliteTenant } from "@era/satellite-kit";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { fetchFnbPoolOrganizationIds } from "@/lib/public-outlet.service";
import { prisma } from "@/lib/prisma";
import { applyFnbFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

export function ensureFnbFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) => applyFnbFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startFnbFiscalSaleQueueBackgroundDrain(): void {
  ensureFnbFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain({
    drainContext: {
      ...createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: fetchFnbPoolOrganizationIds,
      }),
      runInOrganization: (organizationId, fn) =>
        runWithSatelliteTenant({ organizationId }, async () => await fn()),
    },
  });
  drainStarted = true;
}