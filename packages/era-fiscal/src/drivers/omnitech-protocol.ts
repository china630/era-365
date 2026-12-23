import { createHash } from "crypto";
import type {
  FiscalReceiptMetadata,
  SaleLine,
  Tender,
} from "../types";
import { FISCAL_ERROR, FiscalError } from "../types";

export const OMNITECH_CHECK = {
  SALE: 1,
  PREPAY: 34,
  ROLLBACK: 10,
  X_REPORT: 12,
  Z_REPORT: 13,
  SHIFT_STATUS: 14,
  OPEN_SHIFT: 15,
  HISTORY: 17,
  LAST_DOCUMENT: 37,
  LOGIN: 40,
  GET_INFO: 41,
  MONEY_BACK: 100,
} as const;

export const OMNITECH_HTTP_TIMEOUT_MS = 30_000;
export const OMNITECH_POS_TIMEOUT_MS = 210_000;

const MONEY_EPS = 0.02;
const FORBIDDEN_ITEM_CHARS = /[\u0000-\u001F\u007F"'`\\<>{}[\]|^~]/g;

export type OmnitechEnvelope = {
  requestData: {
    checkData: Record<string, unknown>;
    tokenData?: {
      parameters: Record<string, unknown>;
      operationId?: string;
      version?: number;
    };
    access_token?: string;
  };
  int_ref?: string;
};

export type OmnitechResponse = {
  httpStatus: number;
  body: Record<string, unknown>;
};

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function sanitizeItemName(name: string): string {
  const cleaned = name.replace(FORBIDDEN_ITEM_CHARS, " ").replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 128) || "Item";
}

/** Map kit VAT percent onto OmniCashier `itemVatPercent` values. */
export function mapItemVatPercent(vatRate?: number): number {
  if (vatRate == null || Number.isNaN(vatRate)) return 18.0;
  const r = Number(vatRate);
  if (r === 18 || r === 18.0) return 18.0;
  if (r === 0) return 0.0;
  if (r === 8) return 8.0;
  if (r === 2) return 2.0;
  if (r < 0) return 18.0;
  return roundMoney(r);
}

export function lineGross(line: SaleLine): number {
  const discount = line.discount ?? 0;
  return roundMoney(line.qty * line.unitPrice - discount);
}

export function lineVatAmount(line: SaleLine): number {
  const gross = lineGross(line);
  const rate = mapItemVatPercent(line.vatRate);
  if (rate <= 0) return 0;
  return roundMoney((gross * rate) / (100 + rate));
}

export function deterministicIntRef(documentRef: string): string {
  const trimmed = documentRef.trim();
  if (trimmed.length > 0 && trimmed.length <= 64 && /^[A-Za-z0-9._:-]+$/.test(trimmed)) {
    return trimmed;
  }
  return createHash("sha256").update(trimmed || "sale").digest("hex").slice(0, 32);
}

export type TenderSplit = {
  cashSum: number;
  cashlessSum: number;
  prepaymentSum: number;
  creditSum: number;
  rrn?: string;
  cardRoutedToPos: boolean;
};

export function splitTenders(
  tenders: Tender[],
  bankTerminalId?: string | null,
): TenderSplit {
  let cashSum = 0;
  let cashlessSum = 0;
  let prepaymentSum = 0;
  let creditSum = 0;
  let rrn: string | undefined;
  let sawCard = false;
  let cardExternal = false;

  for (const t of tenders) {
    const method = t.method.trim().toUpperCase();
    const amount = roundMoney(t.amount);
    if (method === "CASH") cashSum = roundMoney(cashSum + amount);
    else if (method === "PREPAYMENT" || method === "PREPAY" || method === "DEPOSIT") {
      prepaymentSum = roundMoney(prepaymentSum + amount);
    } else if (method === "CREDIT") {
      creditSum = roundMoney(creditSum + amount);
    } else {
      cashlessSum = roundMoney(cashlessSum + amount);
      sawCard = true;
      if (t.entryMode === "EXTERNAL") cardExternal = true;
      if (t.external?.rrn?.trim()) rrn = t.external.rrn.trim();
    }
  }

  const linkedPos = Boolean(bankTerminalId?.trim());
  const cardRoutedToPos = sawCard && cashlessSum > 0 && linkedPos && !cardExternal;
  return { cashSum, cashlessSum, prepaymentSum, creditSum, rrn, cardRoutedToPos };
}

export function buildSaleItems(lines: SaleLine[]): Array<Record<string, unknown>> {
  return lines.map((line, idx) => {
    const itemSum = lineGross(line);
    return {
      itemName: sanitizeItemName(line.name),
      itemCode: line.sku?.trim() || String(idx + 1),
      itemQuantity: line.qty,
      itemPrice: roundMoney(line.unitPrice),
      itemSum,
      itemVatPercent: mapItemVatPercent(line.vatRate),
      discount: line.discount ?? 0,
    };
  });
}

export function buildVatAmounts(
  lines: SaleLine[],
): Array<{ vatPercent: number; vatSum: number }> {
  const byRate = new Map<number, number>();
  for (const line of lines) {
    const rate = mapItemVatPercent(line.vatRate);
    byRate.set(rate, roundMoney((byRate.get(rate) ?? 0) + lineVatAmount(line)));
  }
  return [...byRate.entries()].map(([vatPercent, vatSum]) => ({ vatPercent, vatSum }));
}

export function scaleVatAmountsForPrepayApplication(
  vatAmounts: Array<{ vatPercent: number; vatSum: number }>,
  itemSum: number,
  payableSum: number,
): Array<{ vatPercent: number; vatSum: number }> {
  if (itemSum <= MONEY_EPS || Math.abs(itemSum - payableSum) <= MONEY_EPS) {
    return vatAmounts;
  }
  const ratio = payableSum / itemSum;
  return vatAmounts.map((row) => ({
    vatPercent: row.vatPercent,
    vatSum: roundMoney(row.vatSum * ratio),
  }));
}

/** API 6.20: items show full goods; sum/vatAmounts reflect cash/card/credit paid now only. */
export function assertPrepayApplicationConsistency(input: {
  lines: SaleLine[];
  items: Array<Record<string, unknown>>;
  split: TenderSplit;
  prepaymentSum: number;
  parents: string[];
}): { sum: number; vatAmounts: Array<{ vatPercent: number; vatSum: number }> } {
  if (!input.parents.length) {
    throw new FiscalError(
      FISCAL_ERROR.AMOUNT_MISMATCH,
      "Omnitech prepay application requires prepaymentParents (long_id)",
    );
  }
  const itemSum = roundMoney(
    input.items.reduce((s, it) => s + Number(it.itemSum ?? 0), 0),
  );
  const prepaymentSum = roundMoney(input.prepaymentSum);
  if (prepaymentSum <= 0) {
    throw new FiscalError(
      FISCAL_ERROR.AMOUNT_MISMATCH,
      "Omnitech prepay application requires prepaymentSum > 0",
    );
  }
  const paidNow = roundMoney(
    input.split.cashSum + input.split.cashlessSum + input.split.creditSum,
  );
  const expectedSum = roundMoney(itemSum - prepaymentSum);
  if (Math.abs(paidNow - expectedSum) > MONEY_EPS) {
    throw new FiscalError(
      FISCAL_ERROR.AMOUNT_MISMATCH,
      `Omnitech prepay sale paid-now mismatch: tenders ${paidNow} vs expected ${expectedSum}`,
    );
  }
  if (Math.abs(paidNow + prepaymentSum - itemSum) > MONEY_EPS) {
    throw new FiscalError(
      FISCAL_ERROR.AMOUNT_MISMATCH,
      `Omnitech prepay sale total mismatch: items ${itemSum} vs prepay+tenders ${paidNow + prepaymentSum}`,
    );
  }
  const fullVat = buildVatAmounts(input.lines);
  const vatAmounts = scaleVatAmountsForPrepayApplication(
    fullVat,
    itemSum,
    expectedSum,
  );
  return { sum: expectedSum, vatAmounts };
}

export function assertSaleConsistency(input: {
  lines: SaleLine[];
  tenders: Tender[];
  items: Array<Record<string, unknown>>;
  vatAmounts: Array<{ vatPercent: number; vatSum: number }>;
  split: TenderSplit;
}): number {
  const itemSum = roundMoney(
    input.items.reduce((s, it) => s + Number(it.itemSum ?? 0), 0),
  );
  const tenderSum = roundMoney(
    input.split.cashSum +
      input.split.cashlessSum +
      input.split.prepaymentSum +
      input.split.creditSum,
  );
  if (Math.abs(itemSum - tenderSum) > MONEY_EPS) {
    throw new FiscalError(
      FISCAL_ERROR.AMOUNT_MISMATCH,
      `Omnitech sale sum mismatch: items ${itemSum} vs tenders ${tenderSum}`,
    );
  }
  const vatFromItems = roundMoney(
    input.lines.reduce((s, line) => s + lineVatAmount(line), 0),
  );
  const vatFromBuckets = roundMoney(
    input.vatAmounts.reduce((s, row) => s + row.vatSum, 0),
  );
  if (Math.abs(vatFromItems - vatFromBuckets) > MONEY_EPS) {
    throw new FiscalError(
      FISCAL_ERROR.VAT_MISMATCH,
      `Omnitech VAT mismatch: items ${vatFromItems} vs vatAmounts ${vatFromBuckets}`,
    );
  }
  return itemSum;
}

export function saleTimeoutMs(split: TenderSplit, env = process.env): number {
  const pos = split.cashlessSum > 0 && split.cardRoutedToPos;
  if (pos) {
    const override = Number(env.ERA_FISCAL_OMNITECH_POS_TIMEOUT_MS);
    return Number.isFinite(override) && override > 0
      ? override
      : OMNITECH_POS_TIMEOUT_MS;
  }
  const override = Number(env.ERA_FISCAL_OMNITECH_TIMEOUT_MS);
  return Number.isFinite(override) && override > 0
    ? override
    : OMNITECH_HTTP_TIMEOUT_MS;
}

export function extractAccessToken(body: Record<string, unknown>): string | undefined {
  const direct = body.access_token ?? body.accessToken;
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  const data = asRecord(body.data) ?? asRecord(body.Data);
  const nested = data?.access_token ?? data?.accessToken;
  if (typeof nested === "string" && nested.trim()) return nested.trim();
  return undefined;
}

export function responseCode(body: Record<string, unknown>): string {
  const raw = body.code ?? body.Code ?? body.errorCode ?? body.status;
  if (raw == null) return "";
  return String(raw);
}

export function responseMessage(body: Record<string, unknown>): string {
  const raw = body.message ?? body.Message ?? body.error ?? body.detail;
  return typeof raw === "string" ? raw : "";
}

export function isUnauthorizedResponse(
  httpStatus: number,
  body: Record<string, unknown>,
): boolean {
  if (httpStatus === 401) return true;
  const code = responseCode(body).toLowerCase();
  const msg = responseMessage(body).toLowerCase();
  if (["401", "unauthorized", "token_expired", "invalid_token"].includes(code)) {
    return true;
  }
  return /unauthori[sz]ed|token.*(expir|invalid)|expired.?token/.test(msg);
}

export function isSuccessResponse(
  httpStatus: number,
  body: Record<string, unknown>,
): boolean {
  if (httpStatus < 200 || httpStatus >= 300) return false;
  if (isUnauthorizedResponse(httpStatus, body)) return false;
  const code = responseCode(body);
  if (!code) return true;
  return code === "0" || code.toLowerCase() === "ok" || code.toLowerCase() === "success";
}

export function documentPayload(body: Record<string, unknown>): Record<string, unknown> {
  return (
    asRecord(body.data) ??
    asRecord(body.Data) ??
    asRecord(body.result) ??
    body
  );
}

export function metadataFromDocument(
  doc: Record<string, unknown>,
  fallbackIntRef?: string,
): FiscalReceiptMetadata {
  const longId = str(doc.long_id ?? doc.longId ?? doc.document_id ?? doc.documentId);
  const shortId = str(doc.short_id ?? doc.shortId ?? doc.short_document_id);
  const documentNumber = str(doc.document_number ?? doc.documentNumber);
  const shiftNumber = str(
    doc.shift_number ?? doc.shiftNumber ?? doc.shift_document_number,
  );
  const intRef = str(doc.int_ref ?? doc.intRef) ?? fallbackIntRef;
  return {
    ...(longId ? { longId } : {}),
    ...(shortId ? { shortId } : {}),
    ...(documentNumber ? { documentNumber } : {}),
    ...(shiftNumber ? { shiftNumber } : {}),
    ...(intRef ? { intRef } : {}),
  };
}

export function receiptIdFromMetadata(
  meta: FiscalReceiptMetadata,
  fallback: string,
): string {
  return meta.longId || meta.shortId || meta.documentNumber || fallback;
}

export function qrFromDocument(doc: Record<string, unknown>): string | null {
  return str(doc.qr ?? doc.qrPayload ?? doc.qr_code ?? doc.qrCode) ?? null;
}

export function historyDocuments(body: Record<string, unknown>): Record<string, unknown>[] {
  const data = documentPayload(body);
  const list =
    (Array.isArray(data.documents) && data.documents) ||
    (Array.isArray(data.items) && data.items) ||
    (Array.isArray(data.history) && data.history) ||
    (Array.isArray(body.documents) && body.documents) ||
    [];
  return list.filter((row): row is Record<string, unknown> => !!row && typeof row === "object");
}

export function findDocumentByIntRef(
  docs: Record<string, unknown>[],
  intRef: string,
): Record<string, unknown> | undefined {
  return docs.find((d) => str(d.int_ref ?? d.intRef) === intRef);
}

export function formatOmnitechDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** OmniCashier history (`check_type` 17) requires date_start and date_end. */
export function omnitechHistoryDateRange(
  now = new Date(),
  daysBack = 2,
): { date_start: string; date_end: string } {
  const end = now;
  const start = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
  return {
    date_start: formatOmnitechDateTime(start),
    date_end: formatOmnitechDateTime(end),
  };
}

function asRecord(v: unknown): Record<string, unknown> | undefined {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return undefined;
}

function str(v: unknown): string | undefined {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}
