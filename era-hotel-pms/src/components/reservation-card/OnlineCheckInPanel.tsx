'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { showApiError, showSuccess } from '@era/satellite-kit/ui';

type Status = {
  phase: 'NONE' | 'AWAITING' | 'COMPLETED';
  expiresAt: string | null;
};

export function OnlineCheckInPanel({ reservationId }: { reservationId: string }) {
  const t = useTranslations('onlineCheckIn');
  const [hidden, setHidden] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/reservations/${reservationId}/online-checkin`);
    if (res.status === 403 || res.status === 404) {
      setHidden(true);
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setStatus(data as Status);
  }, [reservationId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (hidden || !status) return null;

  async function issue() {
    setBusy(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/online-checkin/link`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('linkFailed'));
        return;
      }
      const path = typeof data.path === 'string' ? data.path : '';
      const absolute = path ? `${window.location.origin}${path}` : '';
      setLink(absolute);
      setStatus({ phase: 'AWAITING', expiresAt: data.expiresAt ?? null });
      showSuccess(t('linkReady'));
    } finally {
      setBusy(false);
    }
  }

  const label =
    status.phase === 'COMPLETED' ? t('statusCompleted') : status.phase === 'AWAITING' ? t('statusAwaiting') : t('statusNone');

  return (
    <div className="mb-3 rounded-lg border border-[#D5DADF] bg-[#F8F9FA] px-3 py-2 text-[0.8125rem]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <span className="font-medium text-[#2C3E50]">{t('title')}</span>
          <span className="ml-2 rounded bg-white px-2 py-0.5 text-xs text-[#2980B9]">{label}</span>
        </p>
        {status.phase !== 'COMPLETED' ? (
          <button
            type="button"
            className="rounded bg-[#2980B9] px-2 py-1 text-xs text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void issue()}
          >
            {t('issueLink')}
          </button>
        ) : null}
      </div>
      {link ? (
        <p className="mt-2 break-all text-xs text-[#34495E]">
          {t('copyHint')}{' '}
          <a className="text-[#2980B9] underline" href={link}>
            {link}
          </a>
        </p>
      ) : null}
    </div>
  );
}
