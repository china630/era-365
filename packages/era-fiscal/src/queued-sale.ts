import { OmnitechFiscalDriver } from "./drivers/omnitech";
import {
  deterministicIntRef,
  receiptIdFromMetadata,
} from "./drivers/omnitech-protocol";
import { getFiscalSaleQueueStore } from "./sale-queue";
import type { FiscalDriver } from "./types";
import { FISCAL_ERROR, FiscalError, type SaleInput, type SaleResult } from "./types";

async function tryRecoverFromRegister(
  driver: FiscalDriver,
  input: SaleInput & { fiscalDeviceId: string },
  intRef: string,
): Promise<SaleResult | null> {
  if (driver.name !== "omnitech") return null;
  const omn = driver as OmnitechFiscalDriver;
  const hist = await omn.history({
    organizationId: input.organizationId,
    fiscalDeviceId: input.fiscalDeviceId,
    intRef,
  });
  const meta = hist[0];
  if (!meta) return null;
  return {
    receiptId: receiptIdFromMetadata(meta, `OMNI-${intRef}`),
    qrPayload: null,
    driver: "omnitech-http",
    fiscalDeviceId: input.fiscalDeviceId,
    bankTerminalId: input.bankTerminalId ?? null,
    fiscalMetadata: meta,
  };
}

export async function drainWaitingSalesForDevice(
  fiscalDeviceId: string,
  driver: FiscalDriver,
): Promise<void> {
  const store = getFiscalSaleQueueStore();
  if (!store) return;
  const waiting = await store.listWaitingForDevice(fiscalDeviceId);
  for (const row of waiting) {
    if (row.status !== "WAITING_REGISTER") continue;
    try {
      await executeQueuedDriverSale(
        driver,
        row.saleInput as SaleInput & { fiscalDeviceId: string },
        row.prevDocNumber,
      );
    } catch {
      // Leave row waiting; caller may surface manual review separately.
    }
  }
}

export async function executeQueuedDriverSale(
  driver: FiscalDriver,
  input: SaleInput & { fiscalDeviceId: string },
  prevDocNumber?: string,
): Promise<SaleResult> {
  const store = getFiscalSaleQueueStore();
  const intRef = deterministicIntRef(input.documentRef);
  if (store) {
    const row = await store.upsertPending({
      organizationId: input.organizationId,
      fiscalDeviceId: input.fiscalDeviceId,
      documentRef: input.documentRef,
      intRef,
      saleInput: input,
    });
    if (row.status === "COMPLETED" && row.result) {
      return row.result;
    }
    if (row.status === "MANUAL_REVIEW") {
      throw new FiscalError(
        FISCAL_ERROR.MANUAL_REVIEW_REQUIRED,
        row.lastError || `Fiscal sale ${input.documentRef} needs manual cashier review`,
      );
    }
    const prev =
      prevDocNumber ??
      input.prevDocNumber ??
      row.prevDocNumber ??
      (await store.lastPrevDocNumber(input.fiscalDeviceId));
    const withPrev: SaleInput & { fiscalDeviceId: string } = {
      ...input,
      prevDocNumber: prev,
    };
    if (row.status === "WAITING_REGISTER") {
      const recovered = await tryRecoverFromRegister(driver, withPrev, intRef);
      if (recovered) {
        await store.markCompleted(
          input.organizationId,
          input.documentRef,
          input.fiscalDeviceId,
          recovered,
        );
        return recovered;
      }
    }
    try {
      const result = await driver.sale(withPrev);
      await store.markCompleted(
        input.organizationId,
        input.documentRef,
        input.fiscalDeviceId,
        result,
      );
      if (result.fiscalMetadata?.documentNumber) {
        await store.rememberPrevDocNumber(
          input.fiscalDeviceId,
          result.fiscalMetadata.documentNumber,
        );
      }
      return result;
    } catch (err) {
      if (err instanceof FiscalError) {
        if (err.code === FISCAL_ERROR.MANUAL_REVIEW_REQUIRED) {
          await store.markManualReview(
            input.organizationId,
            input.documentRef,
            input.fiscalDeviceId,
            err.message,
          );
          throw err;
        }
        if (err.code === FISCAL_ERROR.SALE_UNCONFIRMED) {
          await store.markWaiting(
            input.organizationId,
            input.documentRef,
            input.fiscalDeviceId,
            err.message,
          );
          throw new FiscalError(
            FISCAL_ERROR.SALE_WAITING_REGISTER,
            err.message,
          );
        }
      }
      throw err;
    }
  }
  return driver.sale(input);
}