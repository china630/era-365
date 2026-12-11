import { assertNoCardData } from '@/lib/payments/card-data';
import { PaymentAdapterError } from '@/lib/payments/errors';
import { LiveBankAcquirerAdapter } from '@/lib/payments/live-adapter';
import { MockAcquirerAdapter, resetMockLedger } from '@/lib/payments/mock-adapter';
import { canonicalJson, derivedMockWebhookKey, signPaymentWebhook } from '@/lib/payments/signature';
import { assertGuestPay, assertRefundable, assertVoidable, captureClaim, webhookEffect } from '@/lib/payments/transitions';
import { hotelAuthKind } from '../nest/native/public-api.manifest';
import { ApiAccessGuard } from '../nest/native/guards/api-access.guard';

const ORG = '11111111-1111-4111-8111-111111111111';
const PAN = '4999888877776666';

describe('guest payment adapter', () => {
  beforeEach(() => {
    resetMockLedger();
  });

  it('refuses a card number and does not echo it', () => {
    expect(() => assertNoCardData({ note: PAN })).toThrow(PaymentAdapterError);
    try {
      assertNoCardData({ cvv: '123' });
    } catch (err) {
      expect(err).toBeInstanceOf(PaymentAdapterError);
      expect((err as Error).message).not.toContain(PAN);
      expect((err as Error).message).not.toContain('123');
    }
  });

  it('never approves a live acquirer, with or without credentials', async () => {
    const bare = new LiveBankAcquirerAdapter('KAPITAL', null);
    const configured = new LiveBankAcquirerAdapter('ABB', 'merchant-ref-not-a-card');
    await expect(bare.createPaymentLink({
      intentId: '11111111-1111-4111-8111-111111111112',
      amount: 10,
      currency: 'AZN',
      mode: 'PAYMENT_LINK',
      organizationId: ORG,
      paymentUrl: '/pay/mock/x',
    })).rejects.toMatchObject({ code: 'ACQUIRER_NOT_CONFIGURED' });
    await expect(configured.capture({ externalRef: 'live-1', amount: 10 })).rejects.toMatchObject({
      code: 'ACQUIRER_STUB',
    });
    expect(() => configured.verifyWebhook('{}', 'sha256=00', 'k')).toThrow(PaymentAdapterError);
  });

  it('signs the mock webhook and rejects a different body', async () => {
    const adapter = new MockAcquirerAdapter();
    const created = await adapter.createPaymentLink({
      intentId: '11111111-1111-4111-8111-111111111113',
      amount: 25.5,
      currency: 'AZN',
      mode: 'PAYMENT_LINK',
      organizationId: ORG,
      paymentUrl: '/pay/mock/demo',
    });
    expect(created.status).toBe('PENDING');
    expect(created.externalRef).not.toMatch(/\d{13,19}/);
    const body = canonicalJson({
      organizationId: ORG,
      externalRef: created.externalRef,
      status: 'captured',
      amount: 25.5,
    });
    const key = derivedMockWebhookKey(ORG);
    const signature = signPaymentWebhook(key, body);
    expect(adapter.verifyWebhook(body, signature, key)).toBe(true);
    expect(adapter.verifyWebhook(body.replace('25.5', '26'), signature, key)).toBe(false);
    adapter.markAuthorized(created.externalRef);
    const captured = await adapter.capture({ externalRef: created.externalRef, amount: 25.5 });
    expect(captured.status).toBe('CAPTURED');
    const again = await adapter.capture({ externalRef: created.externalRef, amount: 25.5 });
    expect(again.status).toBe('CAPTURED');
  });

  it('posts a payment link only after confirmation and refuses void after capture', () => {
    expect(captureClaim({ status: 'PENDING', folioPaymentId: null })).toBe('refuse');
    expect(captureClaim({ status: 'AUTHORIZED', folioPaymentId: null })).toBe('post');
    expect(captureClaim({ status: 'CAPTURED', folioPaymentId: 'pay-1' })).toBe('link-existing');
    expect(assertGuestPay('PAYMENT_LINK', 'PENDING')).toBe('post');
    expect(assertGuestPay('PRE_AUTH', 'PENDING')).toBe('authorize');
    expect(assertGuestPay('PRE_AUTH', 'AUTHORIZED')).toBe('done');
    expect(() => assertVoidable('CAPTURED')).toThrow(PaymentAdapterError);
    expect(() => assertRefundable('AUTHORIZED')).toThrow(PaymentAdapterError);
    expect(webhookEffect('PENDING', 'captured')).toBe('post');
    expect(webhookEffect('CAPTURED', 'captured')).toBe('ignore');
    expect(webhookEffect('CAPTURED', 'failed')).toBe('ignore');
  });

  it('classifies the public mock page and the signed webhook', () => {
    expect(hotelAuthKind('/api/public/payments/mock/intent-1')).toBe('public');
    expect(hotelAuthKind('/api/public/payments/webhook')).toBe('webhook-secret');
    expect(hotelAuthKind('/api/admin/payments/provider')).toBe('staff');
    const access = new ApiAccessGuard();
    expect(
      access.canActivate({
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'GET',
            url: '/api/public/payments/mock/intent-1',
            originalUrl: '/api/public/payments/mock/intent-1',
            headers: {},
            get: () => undefined,
          }),
        }),
      } as never),
    ).toBe(true);
    expect(() =>
      access.canActivate({
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            url: '/api/public/payments/webhook',
            originalUrl: '/api/public/payments/webhook',
            headers: {},
            get: () => undefined,
          }),
        }),
      } as never),
    ).toThrow();
  });
});
