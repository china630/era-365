import {
  setFiscalSaleQueueStore,
  setFiscalSaleQueueCompletionHandler,
  startFiscalSaleQueueBackgroundDrain,
} from "@era/fiscal";
import { createPrismaFiscalSaleQueueStore } from "@era/satellite-kit/integration/prisma-fiscal-sale-queue";
import { prisma } from "@/lib/prisma";
import { applyAutoServiceFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

let registered = false;
let drainStarted = false;

export function ensureAutoServiceFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createPrismaFiscalSaleQueueStore(prisma.fiscalSaleQueue));
  setFiscalSaleQueueCompletionHandler((ctx) =>
    applyAutoServiceFiscalSaleQueueCompletion(ctx),
  );
  registered = true;
}

export function startAutoServiceFiscalSaleQueueBackgroundDrain(): void {
  ensureAutoServiceFiscalSaleQueueStore();
  if (drainStarted) return;
  startFiscalSaleQueueBackgroundDrain();
  drainStarted = true;
}