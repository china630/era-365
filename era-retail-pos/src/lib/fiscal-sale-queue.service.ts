import { PrismaClient } from "@prisma/client";
import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { prisma } from "@/lib/prisma";
import { applyRetailFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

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

export function ensureRetailFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(
    createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue, {
      discoverDelegate: fiscalSaleQueueDiscoverDelegate(),
    }),
  );
  setFiscalSaleQueueCompletionHandler((ctx) => applyRetailFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startRetailFiscalSaleQueueBackgroundDrain(): void {
  ensureRetailFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain({
    drainContext: {
      runInOrganization: (organizationId, fn) =>
        Promise.resolve(runWithSatelliteTenant({ organizationId }, fn)),
    },
  });
  drainStarted = true;
}