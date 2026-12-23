import http from "node:http";
import { AddressInfo } from "node:net";

export type MockReceipt = {
  long_id: string;
  short_id: string;
  document_number: number;
  shift_number: number;
  int_ref: string;
  check_type: number;
  items: unknown[];
  sum: number;
  qr: string;
};

export type OmnitechMockOptions = {
  username?: string;
  password?: string;
  expireAfterOps?: number;
  dropAfterPrint?: boolean;
  saleDelayMs?: number;
};

type Json = Record<string, unknown>;

/**
 * Local OmniCashier API v2.0.0 stand-in. POST JSON `{ requestData }` to `/v2`.
 */
export class OmnitechMockServer {
  readonly receipts: MockReceipt[] = [];
  loginCount = 0;
  saleCount = 0;
  lastSaleBody: Json | null = null;
  lastRefundBody: Json | null = null;
  lastRollbackBody: Json | null = null;
  shiftOpen = false;
  concurrent = 0;
  maxConcurrent = 0;

  private server: http.Server | null = null;
  private token: string | null = null;
  private opsSinceLogin = 0;
  private nextDoc = 1;
  private shiftNumber = 1;
  private dropAfterPrint: boolean;
  private expireAfterOps: number;
  private saleDelayMs: number;
  private username: string;
  private password: string;
  endpoint = "";

  constructor(opts: OmnitechMockOptions = {}) {
    this.username = opts.username ?? "SuperApi";
    this.password = opts.password ?? "test-pass";
    this.expireAfterOps = opts.expireAfterOps ?? 0;
    this.dropAfterPrint = opts.dropAfterPrint ?? false;
    this.saleDelayMs = opts.saleDelayMs ?? 0;
  }

  async start(): Promise<string> {
    this.server = http.createServer((req, res) => {
      void this.handle(req, res);
    });
    await new Promise<void>((resolve) => {
      this.server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = this.server.address() as AddressInfo;
    this.endpoint = `http://127.0.0.1:${addr.port}/v2`;
    return this.endpoint;
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  expireToken(): void {
    this.token = null;
  }

  private async handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    this.concurrent += 1;
    this.maxConcurrent = Math.max(this.maxConcurrent, this.concurrent);
    try {
      const raw = await readBody(req);
      let parsed: Json = {};
      try {
        parsed = JSON.parse(raw) as Json;
      } catch {
        json(res, 400, { code: 1, message: "invalid json" });
        return;
      }
      const requestData = asObj(parsed.requestData) ?? {};
      const checkData = asObj(requestData.checkData) ?? {};
      const checkType = Number(checkData.check_type);
      if (checkType === 40) {
        this.handleLogin(requestData, res);
        return;
      }
      const access = str(requestData.access_token);
      if (!this.token || access !== this.token) {
        json(res, 401, { code: 401, message: "unauthorized or expired token" });
        return;
      }
      if (this.expireAfterOps > 0 && this.opsSinceLogin >= this.expireAfterOps) {
        this.token = null;
        json(res, 401, { code: 401, message: "token expired" });
        return;
      }
      this.opsSinceLogin += 1;
      await this.dispatch(checkType, checkData, requestData, parsed, req, res);
    } catch (err) {
      if (!res.headersSent && !res.destroyed) {
        json(res, 500, {
          code: 500,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      this.concurrent -= 1;
    }
  }

  private handleLogin(requestData: Json, res: http.ServerResponse): void {
    const params = asObj(asObj(requestData.tokenData)?.parameters) ?? {};
    const name = str(params.name) || str(params.username);
    const password = str(params.password);
    if (name !== this.username || password !== this.password) {
      json(res, 200, { code: 401, message: "invalid credentials" });
      return;
    }
    this.loginCount += 1;
    this.opsSinceLogin = 0;
    this.token = `tok-${this.loginCount}-${Date.now()}`;
    json(res, 200, {
      code: 0,
      message: "Successful operation",
      data: { access_token: this.token },
    });
  }

  private async dispatch(
    checkType: number,
    checkData: Json,
    requestData: Json,
    parsed: Json,
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    switch (checkType) {
      case 41:
        json(res, 200, {
          code: 0,
          data: {
            model: "OmniCashier",
            last_document_id: this.receipts.at(-1)?.long_id ?? null,
            document_number: this.receipts.at(-1)?.document_number ?? 0,
          },
        });
        return;
      case 14:
        json(res, 200, {
          code: 0,
          data: {
            shift_open: this.shiftOpen,
            shift_number: this.shiftNumber,
            document_number: this.receipts.at(-1)?.document_number ?? 0,
          },
        });
        return;
      case 15:
        this.shiftOpen = true;
        json(res, 200, {
          code: 0,
          data: { shift_number: this.shiftNumber, report_id: `OPEN-${this.shiftNumber}` },
        });
        return;
      case 12:
        json(res, 200, {
          code: 0,
          data: { report_id: `X-${this.shiftNumber}`, shift_number: this.shiftNumber },
        });
        return;
      case 13:
        this.shiftOpen = false;
        json(res, 200, {
          code: 0,
          data: { report_id: `Z-${this.shiftNumber}`, shift_number: this.shiftNumber },
        });
        this.shiftNumber += 1;
        return;
      case 1: {
        const params = asObj(asObj(requestData.tokenData)?.parameters) ?? {};
        if (str(params.doc_type) === "sale") {
          const data = asObj(params.data) ?? {};
          const intRef = str(parsed.int_ref) ?? str(checkData.int_ref);
          await this.handleSale({ ...data, int_ref: intRef, check_type: 1 }, req, res);
          return;
        }
        await this.handleSale(checkData, req, res);
        return;
      }
      case 34: {
        const params = asObj(asObj(requestData.tokenData)?.parameters) ?? {};
        const data = asObj(params.data) ?? {};
        const intRef = str(parsed.int_ref) ?? str(checkData.int_ref);
        await this.handleSale({ ...data, int_ref: intRef, check_type: 34 }, req, res);
        return;
      }
      case 10:
        this.lastRollbackBody = checkData;
        json(res, 200, {
          code: 0,
          data: this.issueDoc(10, checkData, Number(checkData.sum ?? 0)),
        });
        return;
      case 100:
        this.handleRefund(checkData, res);
        return;
      case 37: {
        const last = this.receipts.at(-1);
        json(res, 200, { code: 0, data: last ?? {} });
        return;
      }
      case 17: {
        if (!checkData.date_start || !checkData.date_end) {
          json(res, 200, { code: 3, message: "date_start and date_end required" });
          return;
        }
        json(res, 200, { code: 0, data: { documents: this.receipts } });
        return;
      }
      default:
        json(res, 200, { code: 2, message: `unsupported check_type ${checkType}` });
    }
  }

  private async handleSale(
    checkData: Json,
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    this.lastSaleBody = checkData;
    const items = Array.isArray(checkData.items) ? checkData.items : [];
    for (const item of items) {
      const name = str(asObj(item)?.itemName) ?? "";
      if (/["'`\\<>]/.test(name) || /[\u0000-\u001F]/.test(name)) {
        json(res, 200, { code: 3, message: "forbidden itemName characters" });
        return;
      }
    }
    const sum = Number(checkData.sum ?? 0);
    const itemSum = items.reduce(
      (s, it) => s + Number(asObj(it)?.itemSum ?? 0),
      0,
    );
    const cashSum = Number(checkData.cashSum ?? 0);
    const cashlessSum = Number(checkData.cashlessSum ?? 0);
    const prepaymentSum = Number(checkData.prepaymentSum ?? 0);
    const creditSum = Number(checkData.creditSum ?? 0);
    const parents = checkData.parents;
    const prepayApply =
      Array.isArray(parents) &&
      parents.length > 0 &&
      prepaymentSum > 0 &&
      Number(checkData.check_type) === 1;
    if (prepayApply) {
      for (const parentId of parents) {
        const parent = this.receipts.find(
          (r) => r.long_id === parentId && r.check_type === 34,
        );
        if (!parent) {
          json(res, 200, { code: 6, message: "prepay parent not found" });
          return;
        }
      }
      const paidNow = cashSum + cashlessSum + creditSum;
      const tender = paidNow + prepaymentSum;
      if (Math.abs(itemSum - tender) > 0.02 || Math.abs(paidNow - sum) > 0.02) {
        json(res, 200, { code: 4, message: "sum mismatch" });
        return;
      }
    } else {
      const tender = cashSum + cashlessSum + prepaymentSum + creditSum;
      if (Math.abs(itemSum - sum) > 0.02 || Math.abs(tender - sum) > 0.02) {
        json(res, 200, { code: 4, message: "sum mismatch" });
        return;
      }
    }
    if (this.saleDelayMs > 0) {
      await sleep(this.saleDelayMs);
    }
    if (req.aborted || res.destroyed || !res.writable) {
      return;
    }
    const doc = this.issueDoc(Number(checkData.check_type) || 1, checkData, sum);
    this.saleCount += 1;
    if (this.dropAfterPrint) {
      this.dropAfterPrint = false;
      res.destroy();
      return;
    }
    json(res, 200, { code: 0, data: doc });
  }

  private handleRefund(checkData: Json, res: http.ServerResponse): void {
    this.lastRefundBody = checkData;
    if (!str(checkData.parentDocument)) {
      json(res, 200, { code: 5, message: "parentDocument required" });
      return;
    }
    if (!str(checkData.refund_short_document_id)) {
      json(res, 200, { code: 5, message: "refund_short_document_id required" });
      return;
    }
    if (checkData.refund_document_number == null || checkData.refund_document_number === "") {
      json(res, 200, { code: 5, message: "refund_document_number required" });
      return;
    }
    if (!Array.isArray(checkData.items) || checkData.items.length === 0) {
      json(res, 200, { code: 5, message: "refund items required" });
      return;
    }
    const parent = this.receipts.find((r) => r.long_id === checkData.parentDocument);
    if (!parent) {
      json(res, 200, { code: 5, message: "parent document not found" });
      return;
    }
    const doc = this.issueDoc(100, checkData, Number(checkData.sum ?? 0));
    json(res, 200, { code: 0, data: doc });
  }

  private issueDoc(checkType: number, checkData: Json, sum: number): MockReceipt {
    const n = this.nextDoc++;
    const rec: MockReceipt = {
      long_id: `LONG-${n}`,
      short_id: `S${n}`,
      document_number: n,
      shift_number: this.shiftNumber,
      int_ref: str(checkData.int_ref) ?? `auto-${n}`,
      check_type: checkType,
      items: Array.isArray(checkData.items) ? checkData.items : [],
      sum,
      qr: `https://fiscal.example/r/${n}`,
    };
    this.receipts.push(rec);
    return rec;
  }
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(payload);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function asObj(v: unknown): Json | undefined {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Json;
  return undefined;
}

function str(v: unknown): string | undefined {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
