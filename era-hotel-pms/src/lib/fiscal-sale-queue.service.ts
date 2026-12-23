import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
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
  startFiscalSaleQueueBackgroundDrain();
  drainStarted = true;
}

export function resetHotelFiscalSaleQueueStoreForTests(): void {
  registered = false;
  drainStarted = false;
  setFiscalSaleQueueStore(null);
  setFiscalSaleQueueCompletionHandler(null);
}