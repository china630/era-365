import { PaymentAdapterError } from '@/lib/payments/errors';

const FORBIDDEN_KEYS = new Set([
  'pan',
  'cvv',
  'cvc',
  'cvv2',
  'cvc2',
  'cardnumber',
  'cardno',
  'primaryaccountnumber',
  'track1',
  'track2',
  'icc',
  'pinblock',
]);

function foldedKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function looksLikePan(value: string): boolean {
  const compact = value.replace(/[\s-]/g, '');
  return /^\d{13,19}$/.test(compact);
}

/** Refuse card numbers and security codes anywhere in a payload. The message never echoes the value. */
export function assertNoCardData(value: unknown): void {
  walk(value);
}

function walk(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) walk(item);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(foldedKey(key))) {
        throw new PaymentAdapterError(
          'CARD_DATA_REFUSED',
          'The hotel does not accept card numbers or security codes',
          400,
        );
      }
      walk(child);
    }
    return;
  }
  if (typeof value === 'string' && looksLikePan(value)) {
    throw new PaymentAdapterError(
      'CARD_DATA_REFUSED',
      'The hotel does not accept card numbers or security codes',
      400,
    );
  }
}
