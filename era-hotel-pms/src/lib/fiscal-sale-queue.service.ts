import { randomUUID } from "crypto";
import {
  setFiscalSaleQueueStore,
  type FiscalSaleQueueStore,
  type FiscalSaleQueueUpsert,
  type SaleInput,
  type SaleResult,
} from "@era/fiscal";
import { prisma } from "@/lib/prisma";

type QueueRow = {
  organizationId: string;
  fiscalDeviceId: string;
  documentRef: string;
  intRef: string;
  status: string;
  saleInputJson: string;
  resultJson: string | null;
  prevDocNumber: string | null;
  lastError: string | null;
};

function parseSaleInput(raw: string): SaleInput {
  return JSON.parse(raw) as SaleInput;
}

function parseResult(raw: string | null): SaleResult | undefined {
  if (!raw) return undefined;
  return JSON.parse(raw) as SaleResult;
}

function createStore(): FiscalSaleQueueStore {
  return {
    async get(organizationId, documentRef, fiscalDeviceId) {
      const row = await prisma.fiscalSaleQueue.findUnique({
        where: {
          organizationId_fiscalDeviceId_documentRef: {
            organizationId,
            fiscalDeviceId,
            documentRef,
          },
        },
      });
      if (!row) return undefined;
      return mapRow(row);
    },
    async upsertPending(input: FiscalSaleQueueUpsert) {
      const key = {
        organizationId_fiscalDeviceId_documentRef: {
          organizationId: input.organizationId,
          fiscalDeviceId: input.fiscalDeviceId,
          documentRef: input.documentRef,
        },
      };
      const existing = await prisma.fiscalSaleQueue.findUnique({ where: key });
      if (existing?.status === "COMPLETED" && existing.resultJson) {
        return mapRow(existing);
      }
      const row = await prisma.fiscalSaleQueue.upsert({
        where: key,
        create: {
          id: randomUUID(),
          organizationId: input.organizationId,
          fiscalDeviceId: input.fiscalDeviceId,
          documentRef: input.documentRef,
          intRef: input.intRef,
          status: "PENDING",
          saleInputJson: JSON.stringify(input.saleInput),
        },
        update: {
          intRef: input.intRef,
          saleInputJson: JSON.stringify(input.saleInput),
          ...(existing?.status === "MANUAL_REVIEW" || existing?.status === "WAITING_REGISTER"
            ? { status: existing.status }
            : { status: "PENDING" }),
        },
      });
      return mapRow(row);
    },
    async markCompleted(organizationId, documentRef, fiscalDeviceId, result) {
      await prisma.fiscalSaleQueue.update({
        where: {
          organizationId_fiscalDeviceId_documentRef: {
            organizationId,
            fiscalDeviceId,
            documentRef,
          },
        },
        data: {
          status: "COMPLETED",
          resultJson: JSON.stringify(result),
          lastError: null,
          prevDocNumber: result.fiscalMetadata?.documentNumber ?? undefined,
        },
      });
    },
    async markWaiting(organizationId, documentRef, fiscalDeviceId, lastError) {
      await prisma.fiscalSaleQueue.update({
        where: {
          organizationId_fiscalDeviceId_documentRef: {
            organizationId,
            fiscalDeviceId,
            documentRef,
          },
        },
        data: { status: "WAITING_REGISTER", lastError: lastError ?? null },
      });
    },
    async markManualReview(organizationId, documentRef, fiscalDeviceId, reason) {
      await prisma.fiscalSaleQueue.update({
        where: {
          organizationId_fiscalDeviceId_documentRef: {
            organizationId,
            fiscalDeviceId,
            documentRef,
          },
        },
        data: { status: "MANUAL_REVIEW", lastError: reason },
      });
    },
    async lastPrevDocNumber(fiscalDeviceId) {
      const row = await prisma.fiscalSaleQueue.findFirst({
        where: { fiscalDeviceId, status: "COMPLETED", prevDocNumber: { not: null } },
        orderBy: { updatedAt: "desc" },
        select: { prevDocNumber: true },
      });
      return row?.prevDocNumber?.trim() || undefined;
    },
    async rememberPrevDocNumber(fiscalDeviceId, documentNumber) {
      await prisma.fiscalSaleQueue.updateMany({
        where: { fiscalDeviceId, status: "COMPLETED" },
        data: { prevDocNumber: documentNumber },
      });
    },
    async listWaitingForDevice(fiscalDeviceId) {
      const rows = await prisma.fiscalSaleQueue.findMany({
        where: { fiscalDeviceId, status: "WAITING_REGISTER" },
        orderBy: { createdAt: "asc" },
      });
      return rows.map(mapRow);
    },
  };
}

function mapRow(row: QueueRow) {
  const result = parseResult(row.resultJson);
  return {
    organizationId: row.organizationId,
    fiscalDeviceId: row.fiscalDeviceId,
    documentRef: row.documentRef,
    intRef: row.intRef,
    status: row.status as "PENDING" | "WAITING_REGISTER" | "COMPLETED" | "MANUAL_REVIEW",
    saleInput: parseSaleInput(row.saleInputJson),
    result,
    prevDocNumber: row.prevDocNumber ?? undefined,
    lastError: row.lastError ?? undefined,
  };
}

let registered = false;

export function ensureHotelFiscalSaleQueueStore(): void {
  if (registered) return;
  setFiscalSaleQueueStore(createStore());
  registered = true;
}

export function resetHotelFiscalSaleQueueStoreForTests(): void {
  registered = false;
  setFiscalSaleQueueStore(null);
}