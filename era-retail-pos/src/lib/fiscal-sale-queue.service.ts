import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { prisma } from "@/lib/prisma";
import { applyRetailFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

export function ensureRetailFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) => applyRetailFiscalSaleQueueCompletion(ctx));
  registered = true;
}

export function startRetailFiscalSaleQueueBackgroundDrain(): void {
  ensureRetailFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain();
  drainStarted = true;
}