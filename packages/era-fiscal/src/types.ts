import type { OrgFiscalSettings } from "./fiscal-settings";

/** Fiscal cash register vs guest bank POS terminal. */
export type FiscalDeviceKind = "FISCAL_KKM" | "BANK_POS";

/** Omnitech sale vs prepayment (check_type 34) receipt. */
export type FiscalReceiptKind = "SALE" | "PREPAY";

export type FiscalDeviceStatus = "active" | "retired";

/** Stable device row (platform SoR or in-memory directory). */
export type FiscalDeviceRef = {
  id: string;
  organizationId: string;
  kind: FiscalDeviceKind;
  providerId: string;
  label: string;
  outletCode?: string | null;
  registerCode?: string | null;
  serial?: string | null;
  /** KIZ / TID / MID etc. */
  externalIds?: Record<string, string>;
  endpoint?: string | null;
  /** Decrypted at Sync hydrate — never persist on satellite disk. */
  secrets?: Record<string, string>;
  status: FiscalDeviceStatus;
  isOrgDefault?: boolean;
  isOutletDefault?: boolean;
  isRegisterDefault?: boolean;
};

export type FiscalContext = {
  organizationId: string;
  outletCode?: string;
  registerRef?: string;
  shiftId?: string;
  /** Explicit shift binding (overrides register/outlet defaults). */
  shiftFiscalDeviceId?: string;
  shiftBankTerminalId?: string;
};

export type SaleLine = {
  sku?: string;
  name: string;
  qty: number;
  unitPrice: number;
  /** VAT rate percent, e.g. 18 */
  vatRate?: number;
  discount?: number;
};

export type TenderExternal = {
  rrn?: string;
  authCode?: string;
  terminalLabel?: string;
  tid?: string;
  mid?: string;
};

export type Tender = {
  method: string;
  amount: number;
  /** EXTERNAL = card already authorized on a physical terminal (no kit bankAuthorize). */
  entryMode?: "POS" | "EXTERNAL";
  external?: TenderExternal;
};

export type SaleInput = {
  documentRef: string;
  lines: SaleLine[];
  tenders: Tender[];
  currency?: "AZN";
  fiscalDeviceId?: string;
  bankTerminalId?: string;
  metadata?: Record<string, string>;
  /** Default SALE. PREPAY → OmniCashier check_type 34. */
  receiptKind?: FiscalReceiptKind;
  /** Amount from earlier prepay deposits applied on this sale (Omnitech prepaymentSum). */
  prepaymentSum?: number;
  /** Prepay document long_id values for OmniCashier API 6.20 `parents`. */
  prepaymentParents?: string[];
  /** Org policy; defaults applied when omitted. */
  orgFiscalSettings?: OrgFiscalSettings;
  /** Stable prev_doc_number when resending from the durable queue. */
  prevDocNumber?: string;
} & FiscalContext;

/** Vendor-blind receipt identifiers persisted by satellites after `sale` / `refund`. */
export type FiscalReceiptMetadata = {
  longId?: string;
  shortId?: string;
  documentNumber?: string;
  shiftNumber?: string;
  intRef?: string;
};

export type SaleResult = {
  receiptId: string;
  qrPayload: string | null;
  driver: string;
  fiscalDeviceId: string;
  bankTerminalId?: string | null;
  bankAuthRef?: string | null;
  /** Structured ids for later refund/void. Satellites store this JSON as-is. */
  fiscalMetadata?: FiscalReceiptMetadata | null;
};

export type RefundInput = {
  documentRef: string;
  originalReceiptId: string;
  amount: number;
  currency?: "AZN";
  fiscalDeviceId?: string;
  reason?: string;
  metadata?: Record<string, string>;
  /** Original sale metadata (`longId`, `shortId`, `documentNumber`, …). */
  fiscalMetadata?: FiscalReceiptMetadata | null;
  /** Refunded basket. Optional so existing satellite callers keep compiling. */
  lines?: SaleLine[];
  tenders?: Tender[];
  bankTerminalId?: string;
} & FiscalContext;

export type VoidInput = {
  documentRef: string;
  receiptId: string;
  fiscalDeviceId?: string;
  reason?: string;
  fiscalMetadata?: FiscalReceiptMetadata | null;
  lines?: SaleLine[];
  amount?: number;
} & FiscalContext;

export type DeviceShiftInput = {
  fiscalDeviceId: string;
  openingCash?: number;
} & FiscalContext;

export type DeviceReportResult = {
  reportId: string;
  driver: string;
  payload?: Record<string, unknown>;
};

export type BankAuthInput = {
  bankTerminalId: string;
  amount: number;
  currency?: "AZN";
  documentRef: string;
  metadata?: Record<string, string>;
} & FiscalContext;

export type BankAuthResult = {
  authRef: string;
  driver: string;
  amount: number;
};

export type DeviceStatusResult = {
  online: boolean;
  driver: string;
  lastReceiptId?: string | null;
  detail?: string;
};

/** @deprecated Prefer SaleInput — kept for mid-migration adapters. */
export type FiscalizeInput = {
  documentRef: string;
  amount: number;
  currency?: "AZN";
  paymentMethod: string;
  registerRef?: string;
  outletCode?: string;
  organizationId?: string;
  fiscalDeviceId?: string;
  bankTerminalId?: string;
  shiftFiscalDeviceId?: string;
  shiftBankTerminalId?: string;
  lines?: SaleLine[];
  metadata?: Record<string, string>;
  receiptKind?: FiscalReceiptKind;
  orgFiscalSettings?: OrgFiscalSettings;
  prepaymentSum?: number;
  prepaymentParents?: string[];
};

/** @deprecated Prefer SaleResult. */
export type FiscalizeResult = {
  receiptId: string;
  qrPayload: string | null;
  driver: string;
  fiscalDeviceId?: string;
  skipped?: boolean;
  skipReason?: "recorded_no_device" | "parent_fiscal";
  fiscalMetadata?: FiscalReceiptMetadata | null;
};

export type SaleForSatelliteOutcome =
  | SaleResult
  | {
      skipped: true;
      reason: "recorded_no_device";
    };

export class FiscalError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "FiscalError";
  }
}

export const FISCAL_ERROR = {
  DEVICE_SELECTION_REQUIRED: "DEVICE_SELECTION_REQUIRED",
  DEVICE_NOT_FOUND: "DEVICE_NOT_FOUND",
  NOT_IMPLEMENTED: "NOT_IMPLEMENTED",
  LIVE_DEVICE_REQUIRED: "LIVE_DEVICE_REQUIRED",
  CREDENTIALS_INVALID: "CREDENTIALS_INVALID",
  SALE_UNCONFIRMED: "SALE_UNCONFIRMED",
  SALE_WAITING_REGISTER: "SALE_WAITING_REGISTER",
  MANUAL_REVIEW_REQUIRED: "MANUAL_REVIEW_REQUIRED",
  VAT_MISMATCH: "VAT_MISMATCH",
  AMOUNT_MISMATCH: "AMOUNT_MISMATCH",
} as const;

/**
 * Full device protocol. Legacy `fiscalize` is optional — facade adapts to `sale`.
 */
export interface FiscalDriver {
  readonly name: string;
  fiscalize?(input: FiscalizeInput): Promise<FiscalizeResult>;
  sale(input: SaleInput & { fiscalDeviceId: string }): Promise<SaleResult>;
  refund(input: RefundInput & { fiscalDeviceId: string }): Promise<SaleResult>;
  voidReceipt(input: VoidInput & { fiscalDeviceId: string }): Promise<SaleResult>;
  openShift(input: DeviceShiftInput): Promise<DeviceReportResult>;
  xReport(input: DeviceShiftInput): Promise<DeviceReportResult>;
  zReport(input: DeviceShiftInput): Promise<DeviceReportResult>;
  bankAuthorize(input: BankAuthInput): Promise<BankAuthResult>;
  bankCapture(input: BankAuthInput & { authRef: string }): Promise<BankAuthResult>;
  bankReverse(input: BankAuthInput & { authRef: string }): Promise<BankAuthResult>;
  status(input: DeviceShiftInput): Promise<DeviceStatusResult>;
  lastReceipt(input: DeviceShiftInput): Promise<SaleResult | null>;
}
