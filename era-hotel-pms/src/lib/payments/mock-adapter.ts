import { PaymentAdapterError } from '@/lib/payments/errors';
import { moneyEqual } from '@/lib/payments/money';
import { signaturesMatch, signPaymentWebhook } from '@/lib/payments/signature';
import type {
  AcquirerAdapter,
  AcquirerCommandInput,
  AcquirerCommandResult,
  HotelPaymentModeCode,
  HotelPaymentStatusCode,
} from '@/lib/payments/types';

type MockCharge = {
  externalRef: string;
  intentId: string;
  mode: HotelPaymentModeCode;
  amount: number;
  capturedAmount: number;
  refundedAmount: number;
  status: HotelPaymentStatusCode;
  paymentUrl: string | null;
};

const ledger = new Map<string, MockCharge>();

export function resetMockLedger(): void {
  ledger.clear();
}

function copy(row: MockCharge): AcquirerCommandResult {
  return {
    externalRef: row.externalRef,
    paymentUrl: row.paymentUrl,
    status: row.status,
  };
}

function requireRow(externalRef: string): MockCharge {
  const row = ledger.get(externalRef);
  if (!row) {
    throw new PaymentAdapterError('ACQUIRER_UNKNOWN', 'Mock acquirer has no such payment', 404);
  }
  return row;
}

export class MockAcquirerAdapter implements AcquirerAdapter {
  readonly provider = 'MOCK' as const;

  async createPaymentLink(input: AcquirerCommandInput & { paymentUrl: string }): Promise<AcquirerCommandResult> {
    const externalRef = `mock-${input.intentId}`;
    const row: MockCharge = {
      externalRef,
      intentId: input.intentId,
      mode: 'PAYMENT_LINK',
      amount: input.amount,
      capturedAmount: 0,
      refundedAmount: 0,
      status: 'PENDING',
      paymentUrl: input.paymentUrl,
    };
    ledger.set(externalRef, row);
    return copy(row);
  }

  async createPreAuth(input: AcquirerCommandInput): Promise<AcquirerCommandResult> {
    const externalRef = input.mode === 'CARD_ON_FILE' ? `mock-cof-${input.intentId}` : `mock-auth-${input.intentId}`;
    const row: MockCharge = {
      externalRef,
      intentId: input.intentId,
      mode: input.mode,
      amount: input.amount,
      capturedAmount: 0,
      refundedAmount: 0,
      status: 'AUTHORIZED',
      paymentUrl: null,
    };
    ledger.set(externalRef, row);
    return copy(row);
  }

  async capture(input: { externalRef: string; amount: number }): Promise<AcquirerCommandResult> {
    const row = requireRow(input.externalRef);
    if (row.status === 'CAPTURED' || row.status === 'REFUNDED') {
      if (!moneyEqual(row.capturedAmount, input.amount) && row.capturedAmount > 0) {
        throw new PaymentAdapterError('ACQUIRER_AMOUNT', 'Capture amount does not match the hold', 409);
      }
      return copy(row);
    }
    if (row.status !== 'AUTHORIZED') {
      throw new PaymentAdapterError('ACQUIRER_STATE', 'Mock acquirer cannot capture this payment', 409);
    }
    if (input.amount - row.amount > 0.001) {
      throw new PaymentAdapterError('ACQUIRER_AMOUNT', 'Capture exceeds the authorized amount', 409);
    }
    row.status = 'CAPTURED';
    row.capturedAmount = input.amount;
    return copy(row);
  }

  async void(input: { externalRef: string }): Promise<AcquirerCommandResult> {
    const row = requireRow(input.externalRef);
    if (row.status === 'VOIDED') return copy(row);
    if (row.status !== 'PENDING' && row.status !== 'AUTHORIZED') {
      throw new PaymentAdapterError('ACQUIRER_STATE', 'Mock acquirer cannot void this payment', 409);
    }
    row.status = 'VOIDED';
    return copy(row);
  }

  async refund(input: { externalRef: string; amount: number }): Promise<AcquirerCommandResult> {
    const row = requireRow(input.externalRef);
    if (row.status !== 'CAPTURED' && row.status !== 'REFUNDED') {
      throw new PaymentAdapterError('ACQUIRER_STATE', 'Mock acquirer cannot refund this payment', 409);
    }
    const already = row.refundedAmount;
    if (already + input.amount - row.capturedAmount > 0.001) {
      throw new PaymentAdapterError('ACQUIRER_AMOUNT', 'Refund exceeds the captured amount', 409);
    }
    row.refundedAmount = Math.round((already + input.amount) * 100) / 100;
    if (row.refundedAmount + 0.001 >= row.capturedAmount) row.status = 'REFUNDED';
    return copy(row);
  }

  verifyWebhook(canonicalBody: string, signature: string, key: string): boolean {
    return signaturesMatch(signPaymentWebhook(key, canonicalBody), signature.trim());
  }

  async getStatus(externalRef: string): Promise<HotelPaymentStatusCode | null> {
    return ledger.get(externalRef)?.status ?? null;
  }

  markAuthorized(externalRef: string): AcquirerCommandResult {
    const row = requireRow(externalRef);
    if (row.status === 'AUTHORIZED' || row.status === 'CAPTURED' || row.status === 'REFUNDED') return copy(row);
    if (row.status !== 'PENDING') {
      throw new PaymentAdapterError('ACQUIRER_STATE', 'Mock payment cannot be authorized', 409);
    }
    row.status = 'AUTHORIZED';
    return copy(row);
  }

  /** Guest checkout on the mock page. Payment links become captured. Holds become authorized. */
  confirmGuestPay(externalRef: string): AcquirerCommandResult {
    const row = requireRow(externalRef);
    if (row.status === 'CAPTURED' || row.status === 'REFUNDED') return copy(row);
    if (row.status === 'AUTHORIZED' && row.mode !== 'PAYMENT_LINK') return copy(row);
    if (row.status !== 'PENDING' && row.status !== 'AUTHORIZED') {
      throw new PaymentAdapterError('ACQUIRER_STATE', 'Mock payment is not payable', 409);
    }
    if (row.mode === 'PAYMENT_LINK') {
      row.status = 'CAPTURED';
      row.capturedAmount = row.amount;
      return copy(row);
    }
    row.status = 'AUTHORIZED';
    return copy(row);
  }
}
