import { OmnitechFiscalDriver } from "./drivers/omnitech";
import {
  deterministicIntRef,
  receiptIdFromMetadata,
} from "./drivers/omnitech-protocol";
import { notifyFiscalSaleQueueCompleted } from "./queue-completion";
import { fiscalSaleInFlightStaleMs } from "./queue-stale";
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

async function recoverOrSendQueuedSale(
  driver: FiscalDriver,
  input: SaleInput & { fiscalDeviceId: string },
  prevDocNumber: string | undefined,
  options: { ownedInFlight: boolean },
): Promise<SaleResult> {
  const store = getFiscalSaleQueueStore();
  const intRef = deterministicIntRef(input.documentRef);
  if (!store) return driver.sale(input);

  const existingBefore = await store.get(
    input.organizationId,
    input.documentRef,
    input.fiscalDeviceId,
  );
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
  const isRetry = Boolean(existingBefore && existingBefore.status !== "COMPLETED");
  if (isRetry || row.status === "WAITING_REGISTER" || row.status === "IN_FLIGHT") {
    const recovered = await tryRecoverFromRegister(driver, withPrev, intRef);
    if (recovered) {
      await store.markCompleted(
        input.organizationId,
        input.documentRef,
        input.fiscalDeviceId,
        recovered,
      );
      await notifyFiscalSaleQueueCompleted({
        documentRef: input.documentRef,
        saleInput: input,
        result: recovered,
      });
      return recovered;
    }
  }
  const backlogBeforeSend =
    row.status === "WAITING_REGISTER" ? "WAITING_REGISTER" : "PENDING";
  let acquired = options.ownedInFlight;
  if (!acquired) {
    acquired = await store.tryAcquireForSend(
      input.organizationId,
      input.documentRef,
      input.fiscalDeviceId,
    );
  }
  if (!acquired) {
    throw new FiscalError(
      FISCAL_ERROR.NOT_IMPLEMENTED,
      `Fiscal sale ${input.documentRef} is already in flight on the register`,
    );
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
    await notifyFiscalSaleQueueCompleted({
      documentRef: input.documentRef,
      saleInput: input,
      result,
    });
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
    await store.releaseInFlight(
      input.organizationId,
      input.documentRef,
      input.fiscalDeviceId,
      backlogBeforeSend,
    );
    throw err;
  }
}

export async function drainWaitingSalesForDevice(
  fiscalDeviceId: string,
  driver: FiscalDriver,
): Promise<void> {
  const store = getFiscalSaleQueueStore();
  if (!store) return;
  const staleMs = fiscalSaleInFlightStaleMs();
  const waiting = await store.listBacklogForDevice(fiscalDeviceId);
  for (const row of waiting) {
    if (
      row.status !== "WAITING_REGISTER" &&
      row.status !== "PENDING" &&
      row.status !== "IN_FLIGHT"
    ) {
      continue;
    }
    let ownedInFlight = false;
    if (row.status === "IN_FLIGHT") {
      const recovered = await tryRecoverFromRegister(
        driver,
        row.saleInput as SaleInput & { fiscalDeviceId: string },
        row.intRef,
      );
      if (recovered) {
        await store.markCompleted(
          row.organizationId,
          row.documentRef,
          row.fiscalDeviceId,
          recovered,
        );
        await notifyFiscalSaleQueueCompleted({
          documentRef: row.documentRef,
          saleInput: row.saleInput,
          result: recovered,
        });
        continue;
      }
      ownedInFlight = await store.tryAcquireStaleInFlight(
        row.organizationId,
        row.documentRef,
        row.fiscalDeviceId,
        staleMs,
      );
      if (!ownedInFlight) continue;
    }
    try {
      await recoverOrSendQueuedSale(
        driver,
        row.saleInput as SaleInput & { fiscalDeviceId: string },
        row.prevDocNumber,
        { ownedInFlight },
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
  return recoverOrSendQueuedSale(driver, input, prevDocNumber, {
    ownedInFlight: false,
  });
}