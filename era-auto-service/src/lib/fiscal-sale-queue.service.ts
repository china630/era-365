import { PrismaClient } from "@prisma/client";
import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { prisma } from "@/lib/prisma";
import { applyAutoServiceFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

/** Bare client — no tenant extension — for backlog discovery on the drain timer. */
let discoverPrisma: PrismaClient | undefined;

function fiscalSaleQueueDiscoverDelegate() {
  if (!discoverPrisma) {
    discoverPrisma = new PrismaClient({ log: ["error"] });
  }
  return discoverPrisma.fiscalSaleQueue;
}

export function ensureAutoServiceFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(
    createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue, {
      discoverDelegate: fiscalSaleQueueDiscoverDelegate,
    }),
  );
  setFiscalSaleQueueCompletionHandler((ctx) =>
    applyAutoServiceFiscalSaleQueueCompletion(ctx),
  );
  registered = true;
}

export function startAutoServiceFiscalSaleQueueBackgroundDrain(): void {
  ensureAutoServiceFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain({
    drainContext: {
      runInOrganization: (organizationId, fn) =>
        runWithSatelliteTenant({ organizationId }, async () => await fn()),
    },
  });
  drainStarted = true;
}