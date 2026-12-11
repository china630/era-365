'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CARD_CONTAINER_CLASS, PRIMARY_BUTTON_CLASS, TEXT_MUTED_CLASS } from '@era/satellite-kit/ui';

type CheckoutView = {
  amount: number;
  currency: string;
  mode: string;
  status: string;
  mock: true;
  payable: boolean;
};

export default function MockPaymentPage() {
  const t = useTranslations('guestPayments');
  const params = useParams<{ intentId: string }>();
  const intentId = params?.intentId ?? '';
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<CheckoutView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('t') ?? '');
  }, []);

  const load = useCallback(async () => {
    if (token == null) return;
    const res = await fetch(`/api/public/payments/mock/${encodeURIComponent(intentId)}?t=${encodeURIComponent(token)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setView(null);
      setError(data.code === 'ACQUIRER_NOT_MOCK' ? t('payNotMock') : t('payUnavailable'));
      return;
    }
    setError(null);
    setView(data as CheckoutView);
  }, [intentId, token, t]);

  useEffect(() => {
    if (token == null) return;
    void load();
  }, [load, token]);

  async function pay() {
    if (!token) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/public/payments/mock/${encodeURIComponent(intentId)}?t=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pay' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.code === 'ACQUIRER_NOT_MOCK' ? t('payNotMock') : t('payUnavailable'));
        return;
      }
      setError(null);
      setView(data as CheckoutView);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`${CARD_CONTAINER_CLASS} mx-auto mt-8 max-w-md space-y-3 p-4 text-[13px]`}>
      <p className="m-0 text-[12px] font-medium">{t('payMock')}</p>
      <h1 className="m-0 text-[18px] font-medium">{t('payTitle')}</h1>
      <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t('payHint')}</p>
      {error ? <p className="m-0">{error}</p> : null}
      {view ? (
        <>
          <p className="m-0 text-[16px] font-medium">
            {t('amountLabel')}: {view.amount.toFixed(2)} {view.currency}
          </p>
          {view.payable ? (
            <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void pay()}>
              {view.mode === 'PAYMENT_LINK' ? t('payAction') : t('payAuthorize')}
            </button>
          ) : (
            <p className="m-0">{view.status === 'AUTHORIZED' ? t('payAuthorized') : t('payDone')}</p>
          )}
        </>
      ) : null}
    </main>
  );
}
