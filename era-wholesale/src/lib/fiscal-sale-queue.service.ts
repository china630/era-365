import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { prisma } from "@/lib/prisma";
import { applyWholesaleFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

export function ensureWholesaleFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) => applyWholesaleFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startWholesaleFiscalSaleQueueBackgroundDrain(): void {
  ensureWholesaleFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain();
  drainStarted = true;
}