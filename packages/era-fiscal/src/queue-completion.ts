import type { SaleInput, SaleResult } from "./types";

export type FiscalSaleQueueCompletionHandler = (ctx: {
  documentRef: string;
  saleInput: SaleInput;
  result: SaleResult;
}) => void | Promise<void>;

let completionHandler: FiscalSaleQueueCompletionHandler | null = null;

export function setFiscalSaleQueueCompletionHandler(
  handler: FiscalSaleQueueCompletionHandler | null,
): void {
  completionHandler = handler;
}

export function getFiscalSaleQueueCompletionHandler(): FiscalSaleQueueCompletionHandler | null {
  return completionHandler;
}

export async function notifyFiscalSaleQueueCompleted(ctx: {
  documentRef: string;
  saleInput: SaleInput;
  result: SaleResult;
}): Promise<void> {
  const handler = completionHandler;
  if (!handler) return;
  await handler(ctx);
}