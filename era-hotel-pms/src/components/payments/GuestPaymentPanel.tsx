'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  Field,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';

type IntentRow = {
  id: string;
  mode: string;
  amount: number;
  refundedAmount: number;
  capturedAmount: number | null;
  currency: string;
  status: string;
  paymentUrl: string | null;
  fiscalReceiptId: string | null;
  mock: boolean;
};

type ListResponse = {
  provider: string;
  mock: boolean;
  intents: IntentRow[];
};

const STATUS_KEY = {
  PENDING: 'statusPending',
  AUTHORIZED: 'statusAuthorized',
  CAPTURED: 'statusCaptured',
  VOIDED: 'statusVoided',
  REFUNDED: 'statusRefunded',
  FAILED: 'statusFailed',
  EXPIRED: 'statusExpired',
} as const;

const MODE_KEY = {
  PAYMENT_LINK: 'modePaymentLink',
  PRE_AUTH: 'modePreAuth',
  CARD_ON_FILE: 'modeCardOnFile',
} as const;

async function readJson(res: Response) {
  return res.json().catch(() => ({}));
}

export function GuestPaymentPanel({
  reservationId,
  disabled,
  onChanged,
}: {
  reservationId: string;
  disabled?: boolean;
  onChanged?: () => void;
}) {
  const t = useTranslations('guestPayments');
  const [rows, setRows] = useState<IntentRow[]>([]);
  const [mock, setMock] = useState(true);
  const [amount, setAmount] = useState('');
  const [refunds, setRefunds] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/reservations/${reservationId}/payment-intents`);
    const data = (await readJson(res)) as ListResponse & { error?: string };
    if (!res.ok) {
      showApiError(data, t('loadFailedIntents'));
      return;
    }
    setRows(Array.isArray(data.intents) ? data.intents : []);
    setMock(Boolean(data.mock));
  }, [reservationId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(mode: 'PAYMENT_LINK' | 'PRE_AUTH' | 'CARD_ON_FILE') {
    const value = Number(amount);
    if (!value || value <= 0) {
      showApiError({ error: t('amountInvalid') });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/payment-intents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, amount: value, currency: 'AZN' }),
      });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      showSuccess(t('created'));
      setAmount('');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: 'capture' | 'void' | 'refund' | 'simulate', extra?: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/payment-intents/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(extra ?? {}),
      });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      const successKey =
        action === 'capture' ? 'captured' : action === 'void' ? 'voided' : action === 'refund' ? 'refunded' : 'simulated';
      showSuccess(t(successKey));
      await load();
      if (action === 'capture' || action === 'refund' || action === 'simulate') onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function copyLink(url: string) {
    const absolute = url.startsWith('/') ? `${window.location.origin}${url}` : url;
    await navigator.clipboard.writeText(absolute);
    showSuccess(t('copied'));
  }

  function statusLabel(status: string) {
    const key = STATUS_KEY[status as keyof typeof STATUS_KEY];
    return key ? t(key) : t('statusUnknown');
  }

  function modeLabel(mode: string) {
    const key = MODE_KEY[mode as keyof typeof MODE_KEY];
    return key ? t(key) : mode;
  }

  return (
    <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-3 text-[0.8125rem]`} data-testid="guest-payment-panel">
      <div>
        <h2 className="m-0 text-[0.8125rem] font-medium">{t('folioTitle')}</h2>
        <p className={`m-0 mt-1 ${TEXT_MUTED_CLASS}`}>{t('folioHint')}</p>
      </div>
      {rows.length === 0 ? <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t('empty')}</p> : null}
      {rows.map((row) => {
        const openRefund = Math.max(0, (row.capturedAmount ?? row.amount) - row.refundedAmount);
        return (
          <div key={row.id} className="flex flex-wrap items-end gap-2 border-t border-solid pt-2">
            <div className="min-w-[140px]">
              <div className="font-medium">
                {modeLabel(row.mode)} · {row.amount.toFixed(2)} {row.currency}
              </div>
              <div className={TEXT_MUTED_CLASS}>
                {statusLabel(row.status)}
                {row.mock ? ` · ${t('mockBadge')}` : ''}
                {row.fiscalReceiptId ? ` · ${row.fiscalReceiptId}` : ''}
              </div>
            </div>
            {row.paymentUrl ? (
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void copyLink(row.paymentUrl!)}>
                {t('copyLink')}
              </button>
            ) : null}
            {row.status === 'AUTHORIZED' ? (
              <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={disabled || busy} onClick={() => void act(row.id, 'capture')}>
                {t('capture')}
              </button>
            ) : null}
            {row.status === 'PENDING' || row.status === 'AUTHORIZED' ? (
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={disabled || busy} onClick={() => void act(row.id, 'void')}>
                {t('void')}
              </button>
            ) : null}
            {row.status === 'CAPTURED' && openRefund > 0 ? (
              <>
                <Field
                  label={t('refundAmount')}
                  preset="amount"
                  type="number"
                  step="0.01"
                  value={refunds[row.id] ?? openRefund.toFixed(2)}
                  onChange={(event) => setRefunds((prev) => ({ ...prev, [row.id]: event.target.value }))}
                />
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={disabled || busy}
                  onClick={() =>
                    void act(row.id, 'refund', {
                      amount: Number(refunds[row.id] ?? openRefund),
                      reason: t('refundReasonDefault'),
                    })
                  }
                >
                  {t('refund')}
                </button>
              </>
            ) : null}
            {mock && row.status === 'PENDING' ? (
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={disabled || busy} onClick={() => void act(row.id, 'simulate')}>
                {t('simulate')} · {t('mockBadge')}
              </button>
            ) : null}
          </div>
        );
      })}
      <div className="flex flex-wrap items-end gap-2">
        <Field
          label={t('amount')}
          preset="amount"
          type="number"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={disabled || busy} onClick={() => void create('PAYMENT_LINK')}>
          {t('createLink')}
        </button>
        <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={disabled || busy} onClick={() => void create('PRE_AUTH')}>
          {t('createPreAuth')}
        </button>
        <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={disabled || busy} onClick={() => void create('CARD_ON_FILE')}>
          {t('createCardOnFile')}
        </button>
      </div>
    </section>
  );
}
