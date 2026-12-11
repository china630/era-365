export const HOTEL_PAYMENT_PROVIDERS = ['MOCK', 'KAPITAL', 'ABB', 'PASHA'] as const;
export type HotelPaymentProviderCode = (typeof HOTEL_PAYMENT_PROVIDERS)[number];

export const HOTEL_PAYMENT_MODES = ['PAYMENT_LINK', 'PRE_AUTH', 'CARD_ON_FILE'] as const;
export type HotelPaymentModeCode = (typeof HOTEL_PAYMENT_MODES)[number];

export const HOTEL_PAYMENT_STATUSES = [
  'PENDING',
  'AUTHORIZED',
  'CAPTURED',
  'VOIDED',
  'REFUNDED',
  'FAILED',
  'EXPIRED',
] as const;
export type HotelPaymentStatusCode = (typeof HOTEL_PAYMENT_STATUSES)[number];

export const LIVE_PAYMENT_PROVIDERS = ['KAPITAL', 'ABB', 'PASHA'] as const;

export type AcquirerCommandInput = {
  intentId: string;
  amount: number;
  currency: string;
  mode: HotelPaymentModeCode;
  organizationId: string;
};

export type AcquirerCommandResult = {
  externalRef: string;
  paymentUrl: string | null;
  status: HotelPaymentStatusCode;
};

export interface AcquirerAdapter {
  readonly provider: HotelPaymentProviderCode;
  createPaymentLink(input: AcquirerCommandInput & { paymentUrl: string }): Promise<AcquirerCommandResult>;
  createPreAuth(input: AcquirerCommandInput): Promise<AcquirerCommandResult>;
  capture(input: { externalRef: string; amount: number }): Promise<AcquirerCommandResult>;
  void(input: { externalRef: string }): Promise<AcquirerCommandResult>;
  refund(input: { externalRef: string; amount: number }): Promise<AcquirerCommandResult>;
  verifyWebhook(canonicalBody: string, signature: string, key: string): boolean;
  getStatus(externalRef: string): Promise<HotelPaymentStatusCode | null>;
}
