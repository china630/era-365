import type { SaleInput, SaleResult } from "./types";

export type FiscalSaleQueueStatus =
  | "PENDING"
  | "WAITING_REGISTER"
  | "COMPLETED"
  | "MANUAL_REVIEW";

export type FiscalSaleQueueRecord = {
  organizationId: string;
  fiscalDeviceId: string;
  documentRef: string;
  intRef: string;
  status: FiscalSaleQueueStatus;
  saleInput: SaleInput;
  result?: SaleResult;
  prevDocNumber?: string;
  lastError?: string;
};

export type FiscalSaleQueueUpsert = {
  organizationId: string;
  fiscalDeviceId: string;
  documentRef: string;
  intRef: string;
  saleInput: SaleInput;
};

export interface FiscalSaleQueueStore {
  get(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
  ): Promise<FiscalSaleQueueRecord | undefined>;
  upsertPending(input: FiscalSaleQueueUpsert): Promise<FiscalSaleQueueRecord>;
  markCompleted(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    result: SaleResult,
  ): Promise<void>;
  markWaiting(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    lastError?: string,
  ): Promise<void>;
  markManualReview(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    reason: string,
  ): Promise<void>;
  /** Last fiscal document_number successfully linked on this device (for prev_doc_number). */
  lastPrevDocNumber(fiscalDeviceId: string): Promise<string | undefined>;
  rememberPrevDocNumber(fiscalDeviceId: string, documentNumber: string): Promise<void>;
  listWaitingForDevice(fiscalDeviceId: string): Promise<FiscalSaleQueueRecord[]>;
  /** Devices with at least one PENDING or WAITING_REGISTER row. */
  listDevicesWithBacklog(): Promise<string[]>;
  /** Backlog rows for one device (PENDING + WAITING_REGISTER), oldest first. */
  listBacklogForDevice(fiscalDeviceId: string): Promise<FiscalSaleQueueRecord[]>;
}

export function createMemoryFiscalSaleQueueStore(): FiscalSaleQueueStore {
  const byKey = new Map<string, FiscalSaleQueueRecord>();
  const prevDoc = new Map<string, string>();

  const key = (org: string, ref: string, dev: string) => `${org}|${ref}|${dev}`;

  return {
    async get(organizationId, documentRef, fiscalDeviceId) {
      return byKey.get(key(organizationId, documentRef, fiscalDeviceId));
    },
    async upsertPending(input) {
      const k = key(input.organizationId, input.documentRef, input.fiscalDeviceId);
      const existing = byKey.get(k);
      if (existing?.status === "COMPLETED" && existing.result) {
        return existing;
      }
      const row: FiscalSaleQueueRecord = {
        organizationId: input.organizationId,
        fiscalDeviceId: input.fiscalDeviceId,
        documentRef: input.documentRef,
        intRef: input.intRef,
        status:
          existing?.status === "MANUAL_REVIEW" || existing?.status === "WAITING_REGISTER"
            ? existing.status
            : "PENDING",
        saleInput: input.saleInput,
        prevDocNumber: existing?.prevDocNumber ?? prevDoc.get(input.fiscalDeviceId),
      };
      byKey.set(k, row);
      return row;
    },
    async markCompleted(organizationId, documentRef, fiscalDeviceId, result) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return;
      byKey.set(k, { ...row, status: "COMPLETED", result, lastError: undefined });
      const docNo = result.fiscalMetadata?.documentNumber;
      if (docNo) prevDoc.set(fiscalDeviceId, docNo);
    },
    async markWaiting(organizationId, documentRef, fiscalDeviceId, lastError) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return;
      byKey.set(k, { ...row, status: "WAITING_REGISTER", lastError });
    },
    async markManualReview(organizationId, documentRef, fiscalDeviceId, reason) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return;
      byKey.set(k, { ...row, status: "MANUAL_REVIEW", lastError: reason });
    },
    async lastPrevDocNumber(fiscalDeviceId) {
      return prevDoc.get(fiscalDeviceId);
    },
    async rememberPrevDocNumber(fiscalDeviceId, documentNumber) {
      if (documentNumber.trim()) prevDoc.set(fiscalDeviceId, documentNumber.trim());
    },
    async listWaitingForDevice(fiscalDeviceId) {
      return [...byKey.values()].filter(
        (r) =>
          r.fiscalDeviceId === fiscalDeviceId &&
          (r.status === "WAITING_REGISTER" || r.status === "PENDING"),
      );
    },
    async listDevicesWithBacklog() {
      const ids = new Set<string>();
      for (const row of byKey.values()) {
        if (row.status === "PENDING" || row.status === "WAITING_REGISTER") {
          ids.add(row.fiscalDeviceId);
        }
      }
      return [...ids];
    },
    async listBacklogForDevice(fiscalDeviceId) {
      return [...byKey.values()]
        .filter(
          (r) =>
            r.fiscalDeviceId === fiscalDeviceId &&
            (r.status === "PENDING" || r.status === "WAITING_REGISTER"),
        )
        .sort((a, b) => a.documentRef.localeCompare(b.documentRef));
    },
    clear() {
      byKey.clear();
      prevDoc.clear();
    },
  } as FiscalSaleQueueStore & { clear(): void };
}

let globalQueue: FiscalSaleQueueStore | null = null;

export function getFiscalSaleQueueStore(): FiscalSaleQueueStore | null {
  return globalQueue;
}

export function setFiscalSaleQueueStore(store: FiscalSaleQueueStore | null): void {
  globalQueue = store;
}

export function resetFiscalSaleQueueStoreForTests(): void {
  globalQueue = null;
}