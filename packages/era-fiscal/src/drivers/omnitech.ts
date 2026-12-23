import type {
  DeviceReportResult,
  DeviceShiftInput,
  DeviceStatusResult,
  FiscalizeInput,
  FiscalizeResult,
  FiscalReceiptMetadata,
  RefundInput,
  SaleInput,
  SaleResult,
  VoidInput,
} from "../types";
import { FISCAL_ERROR, FiscalError } from "../types";
import { PartialFiscalDriver } from "./partial";
import { withOmnitechEndpointLock } from "./omnitech-queue";
import {
  OMNITECH_CHECK,
  OMNITECH_HTTP_TIMEOUT_MS,
  assertPrepayApplicationConsistency,
  assertSaleConsistency,
  buildSaleItems,
  buildVatAmounts,
  deterministicIntRef,
  documentPayload,
  extractAccessToken,
  findDocumentByIntRef,
  historyDocuments,
  isSuccessResponse,
  isUnauthorizedResponse,
  metadataFromDocument,
  omnitechHistoryDateRange,
  qrFromDocument,
  receiptIdFromMetadata,
  responseMessage,
  saleTimeoutMs,
  splitTenders,
  type OmnitechEnvelope,
} from "./omnitech-protocol";

const tokenCache = new Map<string, string>();
const prevDocCache = new Map<string, string>();

export function resetOmnitechRuntimeForTests(): void {
  tokenCache.clear();
  prevDocCache.clear();
}

type OmnitechCallOpts = {
  timeoutMs?: number;
  skipAuth?: boolean;
  allowUnauthorizedRetry?: boolean;
};

/**
 * Omnitech OmniCashier API v2.0.0 driver.
 * Protocol stays in this module. Satellites never import it.
 * Device credentials: endpoint + apiUsername + apiPassword.
 */
export class OmnitechFiscalDriver extends PartialFiscalDriver {
  readonly name = "omnitech";
  private deviceEndpoint: string | null = null;
  private apiUsername: string | null = null;
  private apiPassword: string | null = null;

  setEndpoint(url: string): void {
    this.deviceEndpoint = url.trim() || null;
  }

  setAuthToken(_token: string): void {
    // v2 uses username/password login; leftover apiToken is ignored.
  }

  setApiCredentials(username: string, password: string): void {
    this.apiUsername = username.trim() || null;
    this.apiPassword = password.trim() || null;
  }

  private baseUrl(): string | undefined {
    return (
      this.deviceEndpoint ||
      process.env.ERA_FISCAL_OMNITECH_URL?.trim() ||
      undefined
    );
  }

  private username(): string | undefined {
    return (
      this.apiUsername ||
      process.env.ERA_FISCAL_OMNITECH_USERNAME?.trim() ||
      undefined
    );
  }

  private password(): string | undefined {
    return (
      this.apiPassword ||
      process.env.ERA_FISCAL_OMNITECH_PASSWORD?.trim() ||
      undefined
    );
  }

  private endpointOrThrow(op: string): string | undefined {
    const base = this.baseUrl();
    if (!base && process.env.ERA_FISCAL_LIVE === "true") {
      throw new Error(
        `Omnitech ${op} requires an endpoint when ERA_FISCAL_LIVE=true`,
      );
    }
    return base;
  }

  private requireLiveCredentials(endpoint: string): void {
    if (!this.username() || !this.password()) {
      throw new FiscalError(
        FISCAL_ERROR.CREDENTIALS_INVALID,
        `Omnitech credentials missing for ${endpoint}`,
      );
    }
  }

  async fiscalize(input: FiscalizeInput): Promise<FiscalizeResult> {
    const base = this.endpointOrThrow("fiscalize");
    if (!base) {
      const id = `OMNI-${Date.now()}`;
      return {
        receiptId: id,
        qrPayload: `omnitech://receipt/${id}?amt=${input.amount}`,
        driver: "omnitech-stub",
      };
    }
    const sale = await this.sale({
      organizationId: input.organizationId ?? "legacy",
      documentRef: input.documentRef,
      fiscalDeviceId: input.fiscalDeviceId ?? "omnitech",
      lines: input.lines?.length
        ? input.lines
        : [{ name: "Sale", qty: 1, unitPrice: input.amount }],
      tenders: [{ method: input.paymentMethod, amount: input.amount }],
      currency: input.currency,
      registerRef: input.registerRef,
      outletCode: input.outletCode,
      bankTerminalId: input.bankTerminalId,
      metadata: input.metadata,
    });
    return {
      receiptId: sale.receiptId,
      qrPayload: sale.qrPayload,
      driver: sale.driver,
      fiscalDeviceId: sale.fiscalDeviceId,
      fiscalMetadata: sale.fiscalMetadata ?? null,
    };
  }

  async sale(input: SaleInput & { fiscalDeviceId: string }): Promise<SaleResult> {
    const base = this.endpointOrThrow("sale");
    if (!base) return super.sale(input);
    this.requireLiveCredentials(base);

    const split = splitTenders(input.tenders, input.bankTerminalId);
    const items = buildSaleItems(input.lines);
    const prepay = input.receiptKind === "PREPAY";
    const parents =
      input.prepaymentParents?.map((p) => p.trim()).filter(Boolean) ?? [];
    const prepaymentSum =
      input.prepaymentSum != null && input.prepaymentSum > 0
        ? input.prepaymentSum
        : split.prepaymentSum;
    const applyingPrepay =
      !prepay && prepaymentSum > 0 && parents.length > 0;

    let sum: number;
    let vatAmounts: Array<{ vatPercent: number; vatSum: number }>;
    if (applyingPrepay) {
      const totals = assertPrepayApplicationConsistency({
        lines: input.lines,
        items,
        split,
        prepaymentSum,
        parents,
      });
      sum = totals.sum;
      vatAmounts = totals.vatAmounts;
    } else {
      vatAmounts = buildVatAmounts(input.lines);
      sum = assertSaleConsistency({
        lines: input.lines,
        tenders: input.tenders,
        items,
        vatAmounts,
        split,
      });
    }
    const intRef = deterministicIntRef(input.documentRef);
    const timeoutMs = saleTimeoutMs(split);

    return withOmnitechEndpointLock(base, async () => {
      await this.ensureShiftOpen(base);
      const prevDoc =
        input.prevDocNumber?.trim() || prevDocCache.get(base) || undefined;
      const checkData: Record<string, unknown> = {
        check_type: prepay ? OMNITECH_CHECK.PREPAY : OMNITECH_CHECK.SALE,
        cashierName: "ERA",
        currency: input.currency ?? "AZN",
        items,
        sum,
        cashSum: split.cashSum,
        cashlessSum: split.cashlessSum,
        prepaymentSum,
        creditSum: split.creditSum,
        bonusSum: 0,
        vatAmounts,
        int_ref: intRef,
      };
      if (prevDoc) checkData.prev_doc_number = prevDoc;
      if (!prepay) {
        if (!split.cardRoutedToPos) {
          checkData.pos_status = "false";
          if (split.rrn) checkData.rrn = split.rrn;
        } else if (split.rrn) {
          checkData.rrn = split.rrn;
        }
      }

      try {
        const body = prepay
          ? await this.callPrepay(base, checkData, intRef, prevDoc, { timeoutMs })
          : applyingPrepay
            ? await this.callSaleWithPrepayParents(
                base,
                checkData,
                parents,
                intRef,
                prevDoc,
                { timeoutMs },
              )
            : await this.call(base, checkData, { timeoutMs });
        return this.saleResultFromBody(body, input, intRef, base);
      } catch (err) {
        if (!isTransportFailure(err)) throw err;
        const recovered = await this.recoverSale(base, intRef, input, {
          allowAmbiguousManualReview: true,
        });
        if (recovered) return recovered;
        throw new FiscalError(
          FISCAL_ERROR.SALE_UNCONFIRMED,
          `Omnitech sale timed out and receipt ${intRef} was not found on the register`,
        );
      }
    });
  }

  async refund(
    input: RefundInput & { fiscalDeviceId: string },
  ): Promise<SaleResult> {
    const base = this.endpointOrThrow("refund");
    if (!base) return super.refund(input);
    this.requireLiveCredentials(base);
    const meta = input.fiscalMetadata ?? {};
    const parentDocument = meta.longId || input.originalReceiptId;
    const lines =
      input.lines?.length
        ? input.lines
        : [{ name: "Refund", qty: 1, unitPrice: input.amount }];
    const items = buildSaleItems(lines);
    const vatAmounts = buildVatAmounts(lines);
    const tenders = input.tenders?.length
      ? input.tenders
      : [{ method: "CASH", amount: input.amount }];
    const split = splitTenders(tenders, input.bankTerminalId);
    const sum = assertSaleConsistency({
      lines,
      tenders,
      items,
      vatAmounts,
      split,
    });

    return withOmnitechEndpointLock(base, async () => {
      const checkData: Record<string, unknown> = {
        check_type: OMNITECH_CHECK.MONEY_BACK,
        parentDocument,
        refund_short_document_id: meta.shortId ?? "",
        refund_document_number: meta.documentNumber ?? "",
        items,
        sum,
        cashSum: split.cashSum,
        cashlessSum: split.cashlessSum,
        vatAmounts,
        int_ref: deterministicIntRef(input.documentRef),
      };
      const body = await this.call(base, checkData, {
        timeoutMs: saleTimeoutMs(split),
      });
      return this.saleResultFromBody(
        body,
        input,
        deterministicIntRef(input.documentRef),
        base,
      );
    });
  }

  async voidReceipt(
    input: VoidInput & { fiscalDeviceId: string },
  ): Promise<SaleResult> {
    const base = this.endpointOrThrow("void");
    if (!base) return super.voidReceipt(input);
    this.requireLiveCredentials(base);
    const meta = input.fiscalMetadata ?? {};
    return withOmnitechEndpointLock(base, async () => {
      const body = await this.call(
        base,
        {
          check_type: OMNITECH_CHECK.ROLLBACK,
          document_id: meta.longId || input.receiptId,
          short_id: meta.shortId,
          document_number: meta.documentNumber,
          int_ref: deterministicIntRef(input.documentRef),
        },
        { timeoutMs: timeoutFromEnv() },
      );
      return this.saleResultFromBody(
        body,
        input,
        deterministicIntRef(input.documentRef),
        base,
      );
    });
  }

  async openShift(input: DeviceShiftInput): Promise<DeviceReportResult> {
    return this.reportOp(input, OMNITECH_CHECK.OPEN_SHIFT, "openShift");
  }

  async xReport(input: DeviceShiftInput): Promise<DeviceReportResult> {
    return this.reportOp(input, OMNITECH_CHECK.X_REPORT, "xReport");
  }

  async zReport(input: DeviceShiftInput): Promise<DeviceReportResult> {
    return this.reportOp(input, OMNITECH_CHECK.Z_REPORT, "zReport");
  }

  async status(input: DeviceShiftInput): Promise<DeviceStatusResult> {
    const base = this.endpointOrThrow("status");
    if (!base) return super.status(input);
    this.requireLiveCredentials(base);
    return withOmnitechEndpointLock(base, async () => {
      const info = await this.call(
        base,
        { check_type: OMNITECH_CHECK.GET_INFO },
        { timeoutMs: timeoutFromEnv() },
      );
      const shift = await this.call(
        base,
        { check_type: OMNITECH_CHECK.SHIFT_STATUS },
        { timeoutMs: timeoutFromEnv() },
      );
      const infoDoc = documentPayload(info);
      const shiftDoc = documentPayload(shift);
      const last =
        str(infoDoc.last_document_id ?? infoDoc.long_id) ??
        str(shiftDoc.last_document_id);
      const shiftNo = str(shiftDoc.shift_number ?? shiftDoc.shiftNumber);
      if (shiftNo) {
        const lastNo = str(shiftDoc.document_number ?? infoDoc.document_number);
        if (lastNo) prevDocCache.set(base, lastNo);
      }
      return {
        online: true,
        driver: "omnitech-http",
        lastReceiptId: last ?? null,
        detail: JSON.stringify({ info: infoDoc, shift: shiftDoc }),
      };
    });
  }

  async lastReceipt(input: DeviceShiftInput): Promise<SaleResult | null> {
    const base = this.endpointOrThrow("lastReceipt");
    if (!base) return super.lastReceipt(input);
    this.requireLiveCredentials(base);
    return withOmnitechEndpointLock(base, async () => {
      const body = await this.call(
        base,
        { check_type: OMNITECH_CHECK.LAST_DOCUMENT },
        { timeoutMs: timeoutFromEnv() },
      );
      const doc = documentPayload(body);
      if (!doc || Object.keys(doc).length === 0) return null;
      const meta = metadataFromDocument(doc);
      if (!meta.longId && !meta.shortId && !meta.documentNumber) return null;
      this.rememberDoc(base, meta);
      return {
        receiptId: receiptIdFromMetadata(meta, input.fiscalDeviceId),
        qrPayload: qrFromDocument(doc),
        driver: "omnitech-http",
        fiscalDeviceId: input.fiscalDeviceId,
        fiscalMetadata: meta,
      };
    });
  }

  /** Recovery / idempotency helper (`check_type: 17`). */
  async history(
    input: DeviceShiftInput & { intRef?: string },
  ): Promise<FiscalReceiptMetadata[]> {
    const base = this.endpointOrThrow("history");
    if (!base) return [];
    this.requireLiveCredentials(base);
    return withOmnitechEndpointLock(base, async () => {
      const docs = await this.fetchHistory(base);
      const filtered = input.intRef
        ? docs.filter((d) => metadataFromDocument(d).intRef === input.intRef)
        : docs;
      return filtered.map((d) => metadataFromDocument(d));
    });
  }

  private async reportOp(
    input: DeviceShiftInput,
    checkType: number,
    op: string,
  ): Promise<DeviceReportResult> {
    const base = this.endpointOrThrow(op);
    if (!base) {
      if (op === "openShift") return super.openShift(input);
      if (op === "xReport") return super.xReport(input);
      return super.zReport(input);
    }
    this.requireLiveCredentials(base);
    return withOmnitechEndpointLock(base, async () => {
      const body = await this.call(
        base,
        { check_type: checkType },
        { timeoutMs: timeoutFromEnv() },
      );
      const doc = documentPayload(body);
      const reportId =
        str(doc.report_id ?? doc.document_id ?? doc.shift_number) ??
        `OMNI-${op}-${Date.now()}`;
      return { reportId, driver: "omnitech-http", payload: doc };
    });
  }

  private async recoverSale(
    endpoint: string,
    intRef: string,
    input: SaleInput & { fiscalDeviceId: string },
    opts: { allowAmbiguousManualReview?: boolean } = {},
  ): Promise<SaleResult | null> {
    let historyFailed = false;
    try {
      const docs = await this.fetchHistory(endpoint);
      const match = findDocumentByIntRef(docs, intRef);
      if (match) {
        const meta = metadataFromDocument(match, intRef);
        return this.toSaleResult(match, meta, input);
      }
    } catch {
      historyFailed = true;
    }
    try {
      const lastBody = await this.call(
        endpoint,
        { check_type: OMNITECH_CHECK.LAST_DOCUMENT },
        { timeoutMs: timeoutFromEnv(), allowUnauthorizedRetry: true },
      );
      const lastDoc = documentPayload(lastBody);
      const lastMeta = metadataFromDocument(lastDoc, undefined);
      if (lastMeta.intRef === intRef) {
        return this.toSaleResult(lastDoc, lastMeta, input);
      }
    } catch {
      if (historyFailed && opts.allowAmbiguousManualReview) {
        throw new FiscalError(
          FISCAL_ERROR.MANUAL_REVIEW_REQUIRED,
          `Omnitech could not confirm whether receipt ${intRef} was printed`,
        );
      }
    }
    if (historyFailed && opts.allowAmbiguousManualReview) {
      throw new FiscalError(
        FISCAL_ERROR.MANUAL_REVIEW_REQUIRED,
        `Omnitech history unavailable for receipt ${intRef}`,
      );
    }
    return null;
  }

  private async fetchHistory(
    endpoint: string,
  ): Promise<Record<string, unknown>[]> {
    const range = omnitechHistoryDateRange();
    const body = await this.call(
      endpoint,
      {
        check_type: OMNITECH_CHECK.HISTORY,
        date_start: range.date_start,
        date_end: range.date_end,
      },
      { timeoutMs: timeoutFromEnv() },
    );
    return historyDocuments(body);
  }

  private async ensureShiftOpen(endpoint: string): Promise<void> {
    const shift = await this.call(
      endpoint,
      { check_type: OMNITECH_CHECK.SHIFT_STATUS },
      { timeoutMs: timeoutFromEnv() },
    );
    const doc = documentPayload(shift);
    const open =
      doc.shift_open === true ||
      doc.shift_open === "true" ||
      doc.shiftOpen === true;
    if (open) return;
    await this.call(
      endpoint,
      { check_type: OMNITECH_CHECK.OPEN_SHIFT },
      { timeoutMs: timeoutFromEnv() },
    );
  }

  private async callPrepay(
    endpoint: string,
    checkData: Record<string, unknown>,
    intRef: string,
    prevDoc: string | undefined,
    opts: OmnitechCallOpts,
  ): Promise<Record<string, unknown>> {
    const {
      int_ref: _ignored,
      check_type: _ct,
      cashierName,
      ...dataFields
    } = checkData;
    return this.callTokenDocument(
      endpoint,
      OMNITECH_CHECK.PREPAY,
      "prepay",
      {
        cashier: cashierName ?? "ERA",
        ...dataFields,
        incomingSum: dataFields.sum,
      },
      intRef,
      prevDoc,
      opts,
    );
  }

  private async callSaleWithPrepayParents(
    endpoint: string,
    checkData: Record<string, unknown>,
    parents: string[],
    intRef: string,
    prevDoc: string | undefined,
    opts: OmnitechCallOpts,
  ): Promise<Record<string, unknown>> {
    const {
      int_ref: _ignored,
      check_type: _ct,
      cashierName,
      prepaymentSum,
      cashSum,
      ...dataFields
    } = checkData;
    const cashReceived = Number(cashSum ?? 0);
    return this.callTokenDocument(
      endpoint,
      OMNITECH_CHECK.SALE,
      "sale",
      {
        cashier: cashierName ?? "ERA",
        parents,
        cashSum,
        ...dataFields,
        prepaymentSum,
        incomingSum: Number.isFinite(cashReceived) ? cashReceived : 0,
      },
      intRef,
      prevDoc,
      opts,
    );
  }

  private async callTokenDocument(
    endpoint: string,
    checkType: number,
    docType: "prepay" | "sale",
    dataFields: Record<string, unknown>,
    intRef: string,
    prevDoc: string | undefined,
    opts: OmnitechCallOpts,
  ): Promise<Record<string, unknown>> {
    const parameters: Record<string, unknown> = {
      doc_type: docType,
      data: dataFields,
    };
    if (prevDoc) parameters.prev_doc_number = prevDoc;
    const token = await this.ensureToken(endpoint);
    const envelope: OmnitechEnvelope & { int_ref?: string } = {
      requestData: {
        checkData: { check_type: checkType },
        access_token: token,
        tokenData: {
          parameters,
          operationId: "createDocument",
          version: 1,
        },
      },
      int_ref: intRef,
    };
    const timeoutMs = opts.timeoutMs ?? timeoutFromEnv();
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(envelope),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw wrapTransport(err);
    }
    const body = await readJson(res);
    if (!isSuccessResponse(res.status, body)) {
      throw new FiscalError(
        FISCAL_ERROR.NOT_IMPLEMENTED,
        `Omnitech ${docType} token document failed: ${responseMessage(body) || res.status}`,
      );
    }
    return body;
  }

  private saleResultFromBody(
    body: Record<string, unknown>,
    input: { fiscalDeviceId: string; bankTerminalId?: string },
    intRef: string,
    endpoint: string,
  ): SaleResult {
    const doc = documentPayload(body);
    const meta = metadataFromDocument(doc, intRef);
    this.rememberDoc(endpoint, meta);
    return this.toSaleResult(doc, meta, input);
  }

  private toSaleResult(
    doc: Record<string, unknown>,
    meta: FiscalReceiptMetadata,
    input: { fiscalDeviceId: string; bankTerminalId?: string },
  ): SaleResult {
    return {
      receiptId: receiptIdFromMetadata(meta, `OMNI-${Date.now()}`),
      qrPayload: qrFromDocument(doc),
      driver: "omnitech-http",
      fiscalDeviceId: input.fiscalDeviceId,
      bankTerminalId: input.bankTerminalId ?? null,
      fiscalMetadata: meta,
    };
  }

  private rememberDoc(endpoint: string, meta: FiscalReceiptMetadata): void {
    if (meta.documentNumber) prevDocCache.set(endpoint, meta.documentNumber);
  }

  private async call(
    endpoint: string,
    checkData: Record<string, unknown>,
    opts: OmnitechCallOpts = {},
  ): Promise<Record<string, unknown>> {
    const allowRetry = opts.allowUnauthorizedRetry !== false;
    const token = opts.skipAuth ? undefined : await this.ensureToken(endpoint);
    const envelope: OmnitechEnvelope = {
      requestData: {
        checkData,
        ...(token ? { access_token: token } : {}),
      },
    };
    const timeoutMs = opts.timeoutMs ?? timeoutFromEnv();
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(envelope),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw wrapTransport(err);
    }

    const body = await readJson(res);
    if (isUnauthorizedResponse(res.status, body) && allowRetry && !opts.skipAuth) {
      tokenCache.delete(endpoint);
      await this.login(endpoint);
      return this.call(endpoint, checkData, {
        ...opts,
        allowUnauthorizedRetry: false,
      });
    }
    if (!isSuccessResponse(res.status, body)) {
      throw new FiscalError(
        FISCAL_ERROR.NOT_IMPLEMENTED,
        `Omnitech check_type ${String(checkData.check_type)} failed: ${
          responseMessage(body) || res.status
        }`,
      );
    }
    return body;
  }

  private async ensureToken(endpoint: string): Promise<string> {
    const cached = tokenCache.get(endpoint);
    if (cached) return cached;
    return this.login(endpoint);
  }

  private async login(endpoint: string): Promise<string> {
    const username = this.username();
    const password = this.password();
    if (!username || !password) {
      throw new FiscalError(
        FISCAL_ERROR.CREDENTIALS_INVALID,
        "Omnitech apiUsername and apiPassword are required",
      );
    }
    const envelope: OmnitechEnvelope = {
      requestData: {
        checkData: { check_type: OMNITECH_CHECK.LOGIN },
        tokenData: {
          parameters: {
            name: username,
            username,
            password,
          },
        },
      },
    };
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(envelope),
        signal: AbortSignal.timeout(timeoutFromEnv()),
      });
    } catch (err) {
      throw wrapTransport(err);
    }
    const body = await readJson(res);
    const token = extractAccessToken(body);
    if (!res.ok || !token) {
      throw new FiscalError(
        FISCAL_ERROR.CREDENTIALS_INVALID,
        `Omnitech login failed: ${responseMessage(body) || res.status}`,
      );
    }
    tokenCache.set(endpoint, token);
    return token;
  }
}

function timeoutFromEnv(): number {
  const override = Number(process.env.ERA_FISCAL_OMNITECH_TIMEOUT_MS);
  return Number.isFinite(override) && override > 0
    ? override
    : OMNITECH_HTTP_TIMEOUT_MS;
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { data: parsed };
  } catch {
    return { message: text };
  }
}

function wrapTransport(err: unknown): Error {
  if (err instanceof Error) {
    const wrapped = new Error(err.message);
    wrapped.name = "OmnitechTransportError";
    (wrapped as Error & { cause?: unknown }).cause = err;
    return wrapped;
  }
  return new Error(String(err));
}

function isTransportFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "OmnitechTransportError") return true;
  if (err.name === "TimeoutError" || err.name === "AbortError") return true;
  return /aborted|timeout|network|fetch failed|econnreset|socket/i.test(
    err.message,
  );
}

function str(v: unknown): string | undefined {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}
