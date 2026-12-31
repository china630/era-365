import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createFiscalSaleQueueDrainContext, runWithSatelliteTenant } from "@era/satellite-kit";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { prisma } from "@/lib/prisma";
import { applyClinicFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

export function ensureClinicFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) => applyClinicFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startClinicFiscalSaleQueueBackgroundDrain(): void {
  ensureClinicFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain({
    drainContext: {
      ...createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: fetchClinicPoolOrganizationIds,
      }),
      runInOrganization: (organizationId, fn) =>
        runWithSatelliteTenant({ organizationId }, async () => await fn()),
    },
  });
  drainStarted = true;
}