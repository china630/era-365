import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import {
  createFiscalSaleQueueDrainContext,
  fetchPoolOrganizationIdsFromOrch,
  runWithSatelliteTenant,
} from "@era/satellite-kit";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { prisma } from "@/lib/prisma";
import { applyWholesaleFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

function fetchWholesalePoolOrganizationIds(): Promise<string[]> {
  return fetchPoolOrganizationIdsFromOrch({ satelliteKey: "industry_wholesale" });
}

export function ensureWholesaleFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) => applyWholesaleFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startWholesaleFiscalSaleQueueBackgroundDrain(): void {
  ensureWholesaleFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain({
    drainContext: {
      ...createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: fetchWholesalePoolOrganizationIds,
      }),
      runInOrganization: (organizationId, fn) =>
        runWithSatelliteTenant({ organizationId }, async () => await fn()),
    },
  });
  drainStarted = true;
}