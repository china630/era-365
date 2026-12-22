import { randomUUID, timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { decimalToNumber, toDecimal } from '@/lib/decimal';
import { requestOrganizationId } from '@/lib/request-organization';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { decryptSecret, encryptSecret } from '@/lib/crypto/secret-box';
import { PaymentAdapterError } from '@/lib/payments/errors';
import { assertNoCardData } from '@/lib/payments/card-data';
import { LiveBankAcquirerAdapter } from '@/lib/payments/live-adapter';
import { MockAcquirerAdapter } from '@/lib/payments/mock-adapter';
import { assertCurrency, assertMoney, moneyEqual, remainingRefundable } from '@/lib/payments/money';
import { canonicalJson, derivedMockWebhookKey } from '@/lib/payments/signature';
import { hashPaymentToken, issuePaymentToken, readPaymentToken } from '@/lib/payments/token';
import {
  assertGuestPay,
  assertRefundable,
  assertVoidable,
  webhookEffect,
  type WebhookEvent,
} from '@/lib/payments/transitions';
import type {
  AcquirerAdapter,
  HotelPaymentModeCode,
  HotelPaymentProviderCode,
  HotelPaymentStatusCode,
} from '@/lib/payments/types';

const LINK_TTL_MS = 24 * 60 * 60 * 1000;
const HOLD_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type IntentRow = Awaited<ReturnType<typeof prisma.hotelPaymentIntent.findFirstOrThrow>>;

export type PaymentIntentView = {
  id: string;
  reservationId: string;
  folioId: string | null;
  provider: HotelPaymentProviderCode;
  mode: HotelPaymentModeCode;
  amount: number;
  capturedAmount: number | null;
  refundedAmount: number;
  currency: string;
  status: HotelPaymentStatusCode;
  externalRef: string | null;
  paymentUrl: string | null;
  fiscalReceiptId: string | null;
  folioPaymentId: string | null;
  expiresAt: string | null;
  createdAt: string;
  mock: boolean;
};

export type ProviderSettingsView = {
  provider: HotelPaymentProviderCode;
  enabled: boolean;
  credentialsConfigured: boolean;
  liveStub: boolean;
};

type Actor = { userId?: string | null };

function orgId(): string {
  return requestOrganizationId();
}

function present(row: IntentRow): PaymentIntentView {
  return {
    id: row.id,
    reservationId: row.reservationId,
    folioId: row.folioId,
    provider: row.provider,
    mode: row.mode,
    amount: decimalToNumber(row.amount),
    capturedAmount: row.capturedAmount == null ? null : decimalToNumber(row.capturedAmount),
    refundedAmount: decimalToNumber(row.refundedAmount),
    currency: row.currency,
    status: row.status,
    externalRef: row.externalRef,
    paymentUrl: row.paymentUrl,
    fiscalReceiptId: row.fiscalReceiptId,
    folioPaymentId: row.folioPaymentId,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    mock: row.provider === 'MOCK',
  };
}

function credentialsConfigured(encrypted: string | null | undefined): boolean {
  if (!encrypted) return false;
  const plain = decryptSecret(encrypted);
  return Boolean(plain && plain.trim());
}

async function loadSettings(): Promise<{
  provider: HotelPaymentProviderCode;
  enabled: boolean;
  credentialsEncrypted: string | null;
}> {
  const row = await prisma.hotelPaymentProviderConfig.findUnique({ where: { organizationId: orgId() } });
  if (!row) return { provider: 'MOCK', enabled: true, credentialsEncrypted: null };
  return {
    provider: row.provider,
    enabled: row.enabled,
    credentialsEncrypted: row.credentialsEncrypted,
  };
}

function adapterFor(settings: {
  provider: HotelPaymentProviderCode;
  enabled: boolean;
  credentialsEncrypted: string | null;
}): AcquirerAdapter {
  if (!settings.enabled) {
    throw new PaymentAdapterError('ACQUIRER_DISABLED', 'Guest payments are turned off for this hotel', 409);
  }
  if (settings.provider === 'MOCK') return new MockAcquirerAdapter();
  const plain = settings.credentialsEncrypted ? decryptSecret(settings.credentialsEncrypted) : null;
  return new LiveBankAcquirerAdapter(settings.provider, plain && plain.trim() ? plain : null);
}

async function requireAdapter(): Promise<{ adapter: AcquirerAdapter; provider: HotelPaymentProviderCode }> {
  const settings = await loadSettings();
  return { adapter: adapterFor(settings), provider: settings.provider };
}

async function auditIntent(actor: Actor, id: string, action: string, changes: Record<string, unknown>) {
  await recordHotelAudit({ userId: actor.userId ?? null }, 'HotelPaymentIntent', id, action, changes);
}

async function requireOpenFolio(reservationId: string, folioId?: string | null) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { id: true },
  });
  if (!reservation) {
    throw new PaymentAdapterError('RESERVATION_NOT_FOUND', 'Reservation was not found', 404);
  }
  const folio = folioId
    ? await prisma.folio.findFirst({ where: { id: folioId, reservationId } })
    : await prisma.folio.findFirst({
        where: { reservationId, type: 'GUEST', status: 'OPEN' },
        orderBy: { createdAt: 'asc' },
      });
  if (!folio || folio.status !== 'OPEN') {
    throw new PaymentAdapterError('FOLIO_REQUIRED', 'An open guest folio is required', 409);
  }
  return folio;
}

async function loadIntent(reservationId: string, intentId: string): Promise<IntentRow> {
  const row = await prisma.hotelPaymentIntent.findFirst({ where: { id: intentId, reservationId } });
  if (!row) throw new PaymentAdapterError('INTENT_NOT_FOUND', 'Payment was not found', 404);
  return expireIfNeeded(row);
}

async function expireIfNeeded(row: IntentRow): Promise<IntentRow> {
  if (row.status !== 'PENDING' || !row.expiresAt || row.expiresAt.getTime() > Date.now()) return row;
  return prisma.hotelPaymentIntent.update({
    where: { id: row.id },
    data: { status: 'EXPIRED', failureCode: 'EXPIRED' },
  });
}

function registerRef(intentId: string): string {
  return `acq:${intentId}`;
}

async function ensureFolioPayment(row: IntentRow, amount: number, userId?: string | null) {
  if (!row.folioId) throw new PaymentAdapterError('FOLIO_REQUIRED', 'An open guest folio is required', 409);
  const ref = registerRef(row.id);
  const existing = await prisma.folioPayment.findFirst({ where: { folioId: row.folioId, registerRef: ref } });
  if (existing) return existing;
  const { postPayment } = await import('@/lib/services/folio.service');
  return postPayment({
    folioId: row.folioId,
    amount,
    paymentMethod: 'CARD',
    registerRef: ref,
    bankReference: row.externalRef ?? undefined,
    createdByUserId: userId ?? undefined,
    allowCredit: true,
    paymentCategory: 'LODGING',
  });
}

async function linkPayment(row: IntentRow, amount: number, userId?: string | null): Promise<IntentRow> {
  if (row.folioPaymentId) return row;
  const won = await prisma.hotelPaymentIntent.updateMany({
    where: {
      id: row.id,
      folioPaymentId: null,
      status: { in: ['PENDING', 'AUTHORIZED', 'CAPTURED'] },
    },
    data: {
      status: 'CAPTURED',
      capturedAt: new Date(),
      capturedAmount: toDecimal(amount),
    },
  });
  if (!won.count) {
    const again = await prisma.hotelPaymentIntent.findUnique({ where: { id: row.id } });
    if (again?.folioPaymentId) return again;
    if (!again || again.status !== 'CAPTURED') {
      throw new PaymentAdapterError('INTENT_STATE', 'Payment cannot be captured', 409);
    }
  }
  try {
    const payment = await ensureFolioPayment(row, amount, userId);
    const linked = await prisma.hotelPaymentIntent.update({
      where: { id: row.id },
      data: {
        status: 'CAPTURED',
        folioPaymentId: payment.id,
        fiscalReceiptId: payment.fiscalReceiptId,
        fiscalMetadata: payment.fiscalMetadata ?? undefined,
        capturedAmount: toDecimal(amount),
        capturedAt: row.capturedAt ?? new Date(),
        failureCode: null,
      },
    });
    await auditIntent({ userId }, linked.id, 'CAPTURE', {
      amount,
      currency: row.currency,
      provider: row.provider,
      folioPaymentId: payment.id,
      fiscalReceiptId: payment.fiscalReceiptId,
      externalRef: row.externalRef,
    });
    return linked;
  } catch (err) {
    const current = await prisma.hotelPaymentIntent.findUnique({ where: { id: row.id } });
    if (current && !current.folioPaymentId) {
      await prisma.hotelPaymentIntent.update({
        where: { id: row.id },
        data: {
          status: row.status === 'CAPTURED' ? 'AUTHORIZED' : row.status,
          capturedAt: row.capturedAt,
          capturedAmount: row.capturedAmount,
        },
      });
    }
    throw err;
  }
}

export async function getProviderSettings(): Promise<ProviderSettingsView> {
  const settings = await loadSettings();
  return {
    provider: settings.provider,
    enabled: settings.enabled,
    credentialsConfigured: settings.provider !== 'MOCK' && credentialsConfigured(settings.credentialsEncrypted),
    liveStub: settings.provider !== 'MOCK',
  };
}

export async function saveProviderSettings(
  input: { provider: HotelPaymentProviderCode; enabled: boolean; credentials?: string },
  actor: Actor,
): Promise<ProviderSettingsView> {
  assertNoCardData(input);
  const organizationId = orgId();
  const existing = await prisma.hotelPaymentProviderConfig.findUnique({ where: { organizationId } });
  let credentialsEncrypted: string | null = null;
  if (input.provider !== 'MOCK') {
    if (input.credentials === undefined) {
      credentialsEncrypted = existing?.credentialsEncrypted ?? null;
    } else if (input.credentials.trim()) {
      assertNoCardData(input.credentials);
      credentialsEncrypted = encryptSecret(input.credentials.trim());
    }
  }
  const saved = await prisma.hotelPaymentProviderConfig.upsert({
    where: { organizationId },
    create: {
      organizationId,
      provider: input.provider,
      enabled: input.enabled,
      credentialsEncrypted,
      updatedBy: actor.userId ?? null,
    },
    update: {
      provider: input.provider,
      enabled: input.enabled,
      credentialsEncrypted,
      updatedBy: actor.userId ?? null,
    },
  });
  await recordHotelAudit({ userId: actor.userId ?? null }, 'HotelPaymentProviderConfig', saved.id, 'UPDATE', {
    provider: saved.provider,
    enabled: saved.enabled,
    credentialsConfigured: saved.provider !== 'MOCK' && credentialsConfigured(saved.credentialsEncrypted),
  });
  return {
    provider: saved.provider,
    enabled: saved.enabled,
    credentialsConfigured: saved.provider !== 'MOCK' && credentialsConfigured(saved.credentialsEncrypted),
    liveStub: saved.provider !== 'MOCK',
  };
}

export async function listPaymentIntents(reservationId: string): Promise<{
  provider: HotelPaymentProviderCode;
  mock: boolean;
  intents: PaymentIntentView[];
}> {
  const { provider } = await requireAdapter();
  const rows = await prisma.hotelPaymentIntent.findMany({
    where: { reservationId },
    orderBy: { createdAt: 'desc' },
  });
  const intents: PaymentIntentView[] = [];
  for (const row of rows) intents.push(present(await expireIfNeeded(row)));
  return { provider, mock: provider === 'MOCK', intents };
}

export async function createPaymentIntent(
  input: {
    reservationId: string;
    mode: HotelPaymentModeCode;
    amount: number;
    currency?: string;
    folioId?: string | null;
    idempotencyKey?: string;
  },
  actor: Actor,
): Promise<PaymentIntentView> {
  assertNoCardData(input);
  const amount = assertMoney(input.amount);
  const currency = assertCurrency(input.currency);
  const organizationId = orgId();
  const idempotencyKey = input.idempotencyKey?.trim() || randomUUID();
  const existing = await prisma.hotelPaymentIntent.findUnique({
    where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
  });
  if (existing) return present(existing);
  const { adapter, provider } = await requireAdapter();
  const folio = await requireOpenFolio(input.reservationId, input.folioId);
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + (input.mode === 'PAYMENT_LINK' ? LINK_TTL_MS : HOLD_TTL_MS));
  const issued =
    input.mode === 'PAYMENT_LINK'
      ? issuePaymentToken({ organizationId, intentId: id, expiresAt: expiresAt.getTime() })
      : null;
  const paymentUrl = issued ? `/pay/mock/${id}?t=${issued.token}` : null;
  const command = { intentId: id, amount, currency, mode: input.mode, organizationId };
  const result =
    input.mode === 'PAYMENT_LINK'
      ? await adapter.createPaymentLink({ ...command, paymentUrl: paymentUrl ?? '' })
      : await adapter.createPreAuth(command);
  const created = await prisma.hotelPaymentIntent.create({
    data: {
      id,
      reservationId: input.reservationId,
      folioId: folio.id,
      provider,
      mode: input.mode,
      amount: toDecimal(amount),
      currency,
      status: result.status,
      externalRef: result.externalRef,
      paymentUrl: result.paymentUrl,
      idempotencyKey,
      publicTokenHash: issued?.hash ?? null,
      expiresAt,
      authorizedAt: result.status === 'AUTHORIZED' ? new Date() : null,
      organizationId,
      createdByUserId: actor.userId ?? null,
    },
  });
  await auditIntent(actor, created.id, 'CREATE', {
    mode: created.mode,
    amount,
    currency,
    provider,
    status: created.status,
    externalRef: created.externalRef,
  });
  return present(created);
}

export async function capturePaymentIntent(
  reservationId: string,
  intentId: string,
  amount: number | undefined,
  actor: Actor,
): Promise<PaymentIntentView> {
  const row = await loadIntent(reservationId, intentId);
  if (row.folioPaymentId) return present(row);
  if (row.status !== 'AUTHORIZED' || !row.externalRef) {
    throw new PaymentAdapterError('INTENT_STATE', 'Only an authorized payment can be captured', 409);
  }
  const captureAmount = amount == null ? decimalToNumber(row.amount) : assertMoney(amount);
  if (captureAmount - decimalToNumber(row.amount) > 0.001) {
    throw new PaymentAdapterError('AMOUNT_INVALID', 'Capture exceeds the authorized amount', 409);
  }
  const { adapter } = await requireAdapter();
  await adapter.capture({ externalRef: row.externalRef, amount: captureAmount });
  const linked = await linkPayment(row, captureAmount, actor.userId);
  return present(linked);
}

export async function voidPaymentIntent(
  reservationId: string,
  intentId: string,
  actor: Actor,
): Promise<PaymentIntentView> {
  const row = await loadIntent(reservationId, intentId);
  assertVoidable(row.status);
  if (row.status === 'VOIDED') return present(row);
  if (!row.externalRef) throw new PaymentAdapterError('INTENT_STATE', 'Payment has no acquirer reference', 409);
  const { adapter } = await requireAdapter();
  await adapter.void({ externalRef: row.externalRef });
  const updated = await prisma.hotelPaymentIntent.update({
    where: { id: row.id },
    data: { status: 'VOIDED', voidedAt: new Date(), failureCode: null },
  });
  await auditIntent(actor, updated.id, 'VOID', { provider: row.provider, externalRef: row.externalRef });
  return present(updated);
}

export async function refundPaymentIntent(
  reservationId: string,
  intentId: string,
  amount: number | undefined,
  reason: string | undefined,
  actor: Actor,
): Promise<PaymentIntentView> {
  const row = await loadIntent(reservationId, intentId);
  assertRefundable(row.status);
  if (!row.externalRef || !row.folioId || !row.folioPaymentId) {
    throw new PaymentAdapterError('INTENT_STATE', 'Captured payment is not posted to the folio', 409);
  }
  const captured = decimalToNumber(row.capturedAmount ?? row.amount);
  const refunded = decimalToNumber(row.refundedAmount);
  const open = remainingRefundable(captured, refunded);
  const refundAmount = amount == null ? open : assertMoney(amount);
  if (refundAmount - open > 0.001) {
    throw new PaymentAdapterError('AMOUNT_INVALID', 'Refund exceeds the captured amount', 409);
  }
  const note = (reason ?? '').trim();
  if (note.length < 3) throw new PaymentAdapterError('REFUND_REASON', 'Refund reason is required', 400);
  const { adapter } = await requireAdapter();
  await adapter.refund({ externalRef: row.externalRef, amount: refundAmount });
  const { postPayment } = await import('@/lib/services/folio.service');
  const payment = await postPayment({
    folioId: row.folioId,
    amount: refundAmount,
    paymentMethod: 'CARD',
    kind: 'REFUND',
    refundOfPaymentId: row.folioPaymentId,
    refundReason: note,
    registerRef: `acq-refund:${row.id}:${Math.round((refunded + refundAmount) * 100)}`,
    bankReference: row.externalRef,
    createdByUserId: actor.userId ?? undefined,
  });
  const nextRefunded = Math.round((refunded + refundAmount) * 100) / 100;
  const full = nextRefunded + 0.001 >= captured;
  const updated = await prisma.hotelPaymentIntent.update({
    where: { id: row.id },
    data: {
      refundedAmount: toDecimal(nextRefunded),
      status: full ? 'REFUNDED' : 'CAPTURED',
      refundedAt: full ? new Date() : row.refundedAt,
      fiscalReceiptId: payment.fiscalReceiptId ?? row.fiscalReceiptId,
      fiscalMetadata: payment.fiscalMetadata ?? row.fiscalMetadata ?? undefined,
    },
  });
  await auditIntent(actor, updated.id, 'REFUND', {
    amount: refundAmount,
    provider: row.provider,
    externalRef: row.externalRef,
    folioPaymentId: payment.id,
    fiscalReceiptId: payment.fiscalReceiptId,
  });
  return present(updated);
}

export async function simulateMockPayment(
  reservationId: string,
  intentId: string,
  actor: Actor,
): Promise<PaymentIntentView> {
  const { adapter } = await requireAdapter();
  if (!(adapter instanceof MockAcquirerAdapter)) {
    throw new PaymentAdapterError('ACQUIRER_NOT_MOCK', 'Simulation is only available for the mock acquirer', 409);
  }
  return confirmOnMock(await loadIntent(reservationId, intentId), adapter, actor);
}

async function confirmOnMock(row: IntentRow, adapter: MockAcquirerAdapter, actor: Actor): Promise<PaymentIntentView> {
  const current = await expireIfNeeded(row);
  const effect = assertGuestPay(current.mode, current.status);
  if (effect === 'done') return present(current);
  if (!current.externalRef) throw new PaymentAdapterError('INTENT_STATE', 'Payment has no acquirer reference', 409);
  adapter.confirmGuestPay(current.externalRef);
  if (effect === 'authorize') {
    const updated = await prisma.hotelPaymentIntent.update({
      where: { id: current.id },
      data: { status: 'AUTHORIZED', authorizedAt: new Date(), failureCode: null },
    });
    await auditIntent(actor, updated.id, 'AUTHORIZE', { provider: 'MOCK', externalRef: current.externalRef });
    return present(updated);
  }
  const linked = await linkPayment(current, decimalToNumber(current.amount), actor.userId);
  return present(linked);
}

export async function readMockCheckout(token: string, now = Date.now()) {
  const parsed = readPaymentToken(token, now);
  if (!parsed) throw new PaymentAdapterError('PAYMENT_LINK_NOT_FOUND', 'Payment link was not found', 404);
  const row = await prisma.hotelPaymentIntent.findFirst({ where: { id: parsed.intentId } });
  if (!row || !tokenMatches(row.publicTokenHash, token)) {
    throw new PaymentAdapterError('PAYMENT_LINK_NOT_FOUND', 'Payment link was not found', 404);
  }
  const { adapter } = await requireAdapter();
  if (!(adapter instanceof MockAcquirerAdapter)) {
    throw new PaymentAdapterError('ACQUIRER_NOT_MOCK', 'This hotel is not on the mock acquirer', 409);
  }
  const current = await expireIfNeeded(row);
  return {
    amount: decimalToNumber(current.amount),
    currency: current.currency,
    mode: current.mode,
    status: current.status,
    mock: true as const,
    payable: current.status === 'PENDING',
  };
}

export async function submitMockCheckout(token: string, now = Date.now()) {
  const parsed = readPaymentToken(token, now);
  if (!parsed) throw new PaymentAdapterError('PAYMENT_LINK_NOT_FOUND', 'Payment link was not found', 404);
  const row = await prisma.hotelPaymentIntent.findFirst({ where: { id: parsed.intentId } });
  if (!row || !tokenMatches(row.publicTokenHash, token)) {
    throw new PaymentAdapterError('PAYMENT_LINK_NOT_FOUND', 'Payment link was not found', 404);
  }
  const { adapter } = await requireAdapter();
  if (!(adapter instanceof MockAcquirerAdapter)) {
    throw new PaymentAdapterError('ACQUIRER_NOT_MOCK', 'This hotel is not on the mock acquirer', 409);
  }
  const view = await confirmOnMock(row, adapter, { userId: null });
  return {
    amount: view.amount,
    currency: view.currency,
    mode: view.mode,
    status: view.status,
    mock: true as const,
    payable: false,
  };
}

function tokenMatches(stored: string | null, token: string): boolean {
  if (!stored) return false;
  const left = Buffer.from(stored);
  const right = Buffer.from(hashPaymentToken(token));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function acceptPaymentWebhook(body: {
  organizationId: string;
  externalRef: string;
  status: WebhookEvent;
  amount: number;
}, signature: string): Promise<{ ok: true; status: HotelPaymentStatusCode }> {
  assertNoCardData(body);
  if (body.organizationId !== orgId()) {
    throw new PaymentAdapterError('WEBHOOK_ORG', 'Webhook organization does not match', 401);
  }
  const amount = assertMoney(body.amount);
  const canonical = canonicalJson(body);
  const { adapter } = await requireAdapter();
  const key = derivedMockWebhookKey(orgId());
  if (!adapter.verifyWebhook(canonical, signature, key)) {
    throw new PaymentAdapterError('WEBHOOK_SIGNATURE', 'Webhook signature was rejected', 401);
  }
  if (!(adapter instanceof MockAcquirerAdapter)) {
    throw new PaymentAdapterError('ACQUIRER_STUB', 'Live acquirer webhooks stay STUB until certification', 501);
  }
  const row = await prisma.hotelPaymentIntent.findFirst({ where: { externalRef: body.externalRef } });
  if (!row) throw new PaymentAdapterError('INTENT_NOT_FOUND', 'Payment was not found', 404);
  if (!moneyEqual(amount, decimalToNumber(row.amount)) && body.status !== 'refunded') {
    throw new PaymentAdapterError('ACQUIRER_AMOUNT', 'Webhook amount does not match the payment', 409);
  }
  const effect = webhookEffect(row.status, body.status);
  if (effect === 'ignore') return { ok: true, status: row.status };
  if (effect === 'authorize') {
    adapter.markAuthorized(row.externalRef!);
    const updated = await prisma.hotelPaymentIntent.update({
      where: { id: row.id },
      data: { status: 'AUTHORIZED', authorizedAt: new Date() },
    });
    await auditIntent({ userId: null }, updated.id, 'WEBHOOK_AUTHORIZE', { externalRef: row.externalRef });
    return { ok: true, status: updated.status };
  }
  if (effect === 'post') {
    if (row.status === 'PENDING') adapter.markAuthorized(row.externalRef!);
    await adapter.capture({ externalRef: row.externalRef!, amount: decimalToNumber(row.amount) });
    const linked = await linkPayment(row, decimalToNumber(row.amount), null);
    return { ok: true, status: linked.status };
  }
  if (effect === 'void') {
    await adapter.void({ externalRef: row.externalRef! });
    const updated = await prisma.hotelPaymentIntent.update({
      where: { id: row.id },
      data: { status: 'VOIDED', voidedAt: new Date() },
    });
    await auditIntent({ userId: null }, updated.id, 'WEBHOOK_VOID', { externalRef: row.externalRef });
    return { ok: true, status: updated.status };
  }
  if (effect === 'fail' || effect === 'expire') {
    const status = effect === 'fail' ? 'FAILED' : 'EXPIRED';
    const updated = await prisma.hotelPaymentIntent.update({
      where: { id: row.id },
      data: { status, failureCode: status },
    });
    await auditIntent({ userId: null }, updated.id, 'WEBHOOK_STATUS', { status, externalRef: row.externalRef });
    return { ok: true, status: updated.status };
  }
  const refundAmount = amount;
  if (!row.folioId || !row.folioPaymentId || !row.externalRef) {
    throw new PaymentAdapterError('INTENT_STATE', 'Captured payment is not posted to the folio', 409);
  }
  const captured = decimalToNumber(row.capturedAmount ?? row.amount);
  const already = decimalToNumber(row.refundedAmount);
  if (refundAmount - remainingRefundable(captured, already) > 0.001) {
    throw new PaymentAdapterError('AMOUNT_INVALID', 'Refund exceeds the captured amount', 409);
  }
  await adapter.refund({ externalRef: row.externalRef, amount: refundAmount });
  const { postPayment } = await import('@/lib/services/folio.service');
  const payment = await postPayment({
    folioId: row.folioId!,
    amount: refundAmount,
    paymentMethod: 'CARD',
    kind: 'REFUND',
    refundOfPaymentId: row.folioPaymentId!,
    refundReason: 'Acquirer webhook refund',
    registerRef: `acq-refund:${row.id}:${Math.round((already + refundAmount) * 100)}`,
    bankReference: row.externalRef,
  });
  const nextRefunded = Math.round((already + refundAmount) * 100) / 100;
  const updated = await prisma.hotelPaymentIntent.update({
    where: { id: row.id },
    data: {
      refundedAmount: toDecimal(nextRefunded),
      status: nextRefunded + 0.001 >= captured ? 'REFUNDED' : 'CAPTURED',
      refundedAt: nextRefunded + 0.001 >= captured ? new Date() : row.refundedAt,
      fiscalReceiptId: payment.fiscalReceiptId ?? row.fiscalReceiptId,
    },
  });
  await auditIntent({ userId: null }, updated.id, 'WEBHOOK_REFUND', {
    amount: refundAmount,
    externalRef: row.externalRef,
    fiscalReceiptId: payment.fiscalReceiptId,
  });
  return { ok: true, status: updated.status };
}

export function webhookOrganizationId(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const value = (body as { organizationId?: unknown }).organizationId;
  return typeof value === 'string' ? value : null;
}
