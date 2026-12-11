import { PaymentAdapterError } from '@/lib/payments/errors';
import type { HotelPaymentModeCode, HotelPaymentStatusCode } from '@/lib/payments/types';

export type CaptureClaim = 'post' | 'link-existing' | 'recover' | 'refuse';

/** Row-level decision before folio money moves. */
export function captureClaim(row: { status: HotelPaymentStatusCode; folioPaymentId: string | null }): CaptureClaim {
  if (row.folioPaymentId) return 'link-existing';
  if (row.status === 'AUTHORIZED') return 'post';
  if (row.status === 'CAPTURED') return 'recover';
  return 'refuse';
}

export function assertGuestPay(mode: HotelPaymentModeCode, status: HotelPaymentStatusCode): 'post' | 'authorize' | 'done' {
  if (status === 'CAPTURED' || status === 'REFUNDED') return 'done';
  if (status === 'AUTHORIZED' && mode !== 'PAYMENT_LINK') return 'done';
  if (status === 'AUTHORIZED' && mode === 'PAYMENT_LINK') return 'post';
  if (status !== 'PENDING') {
    throw new PaymentAdapterError('INTENT_STATE', 'This payment cannot be confirmed', 409);
  }
  return mode === 'PAYMENT_LINK' ? 'post' : 'authorize';
}

export function assertVoidable(status: HotelPaymentStatusCode): void {
  if (status === 'VOIDED') return;
  if (status !== 'PENDING' && status !== 'AUTHORIZED') {
    throw new PaymentAdapterError('INTENT_STATE', 'Only a pending or authorized payment can be voided', 409);
  }
}

export function assertRefundable(status: HotelPaymentStatusCode): void {
  if (status !== 'CAPTURED') {
    throw new PaymentAdapterError('INTENT_STATE', 'Only a captured payment can be refunded', 409);
  }
}

export type WebhookEvent = 'authorized' | 'captured' | 'failed' | 'expired' | 'voided' | 'refunded';

export function webhookEffect(
  status: HotelPaymentStatusCode,
  event: WebhookEvent,
): 'ignore' | 'authorize' | 'post' | 'fail' | 'expire' | 'void' | 'refund' {
  if (status === 'REFUNDED' || status === 'VOIDED' || status === 'FAILED' || status === 'EXPIRED') return 'ignore';
  if (event === 'authorized') {
    if (status === 'AUTHORIZED' || status === 'CAPTURED') return 'ignore';
    return status === 'PENDING' ? 'authorize' : 'ignore';
  }
  if (event === 'captured') {
    if (status === 'CAPTURED') return 'ignore';
    if (status === 'PENDING' || status === 'AUTHORIZED') return 'post';
    return 'ignore';
  }
  if (event === 'failed') return status === 'CAPTURED' ? 'ignore' : 'fail';
  if (event === 'expired') return status === 'PENDING' ? 'expire' : 'ignore';
  if (event === 'voided') return status === 'CAPTURED' ? 'ignore' : 'void';
  if (status !== 'CAPTURED') return 'ignore';
  return 'refund';
}
