import { PaymentAdapterError } from '@/lib/payments/errors';

export function assertMoney(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    throw new PaymentAdapterError('AMOUNT_INVALID', 'Amount is invalid', 400);
  }
  const cents = Math.round(amount * 100);
  if (Math.abs(amount * 100 - cents) > 1e-6) {
    throw new PaymentAdapterError('AMOUNT_INVALID', 'Amount is invalid', 400);
  }
  return cents / 100;
}

export function assertCurrency(currency: string | undefined): string {
  const code = (currency ?? 'AZN').trim().toUpperCase();
  if (code !== 'AZN') {
    throw new PaymentAdapterError('CURRENCY_UNSUPPORTED', 'Only AZN is accepted', 400);
  }
  return code;
}

export function moneyEqual(left: number, right: number): boolean {
  return Math.round(left * 100) === Math.round(right * 100);
}

export function remainingRefundable(captured: number, refunded: number): number {
  const cents = Math.round(captured * 100) - Math.round(refunded * 100);
  return cents > 0 ? cents / 100 : 0;
}
