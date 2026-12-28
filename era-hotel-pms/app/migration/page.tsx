'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  EraListFilterBar,
  useDebouncedValue,
  Field,
  ModalShell,
  PageHeader,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { bakuDateTimeDisplay } from '@era/satellite-kit/time';
import { EregDesk } from '@/components/migration/EregDesk';

type Row = {
  id: string;
  status: string;
  gmsPhase?: string | null;
  guestId: string;
  reservationId: string | null;
  createdAt: string;
  guest?: { fullName: string };
};

type GmsSession = {
  active: boolean;
  expiresAt: string | null;
  emailMasked: string | null;
};

type GmsStatus = {
  phase: string | null;
  history: Array<{ phase: string; at: string; note: string | null }>;
};

export default function MigrationQueuePage() {
  const t = useTranslations('migration');
  const tc = useTranslations('common');
  const [rows, setRows] = useState<Row[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [gmsOpen, setGmsOpen] = useState(false);
  const [mailbox, setMailbox] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [gmsSession, setGmsSession] = useState<GmsSession | null>(null);
  const [gmsDetail, setGmsDetail] = useState<GmsStatus | null>(null);
  const [gmsRowId, setGmsRowId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/migration/registrations');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('loadFailed'));
        return;
      }
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t('loadFailed') });
    }
  }, [t]);

  const loadSession = useCallback(async () => {
    const res = await fetch('/api/migration/gms/session');
    const data = await res.json().catch(() => ({}));
    if (res.ok) setGmsSession(data as GmsSession);
  }, []);

  useEffect(() => {
    void load();
    void loadSession();
  }, [load, loadSession]);

  async function requestOtp() {
    setBusyId('otp');
    try {
      const res = await fetch('/api/migration/gms/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: mailbox }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('gms.requestFailed'));
        return;
      }
      setChallengeId(typeof data.challengeId === 'string' ? data.challengeId : null);
      showSuccess(t('gms.codeSent', { email: data.emailMasked ?? '' }));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmOtp() {
    if (!challengeId) return;
    setBusyId('otp');
    try {
      const res = await fetch('/api/migration/gms/otp/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('gms.confirmFailed'));
        return;
      }
      setOtp('');
      setGmsSession(data as GmsSession);
      showSuccess(t('gms.sessionReady'));
    } finally {
      setBusyId(null);
    }
  }

  async function gmsSubmit(id: string) {
    setBusyId(id);
    setGmsRowId(id);
    try {
      const res = await fetch(`/api/migration/${id}/gms/submit`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('gms.submitFailed'));
        if (data.code === 'GMS_SESSION_EXPIRED') setGmsOpen(true);
        return;
      }
      setGmsDetail(data as GmsStatus);
      showSuccess(t('gms.phaseSent'));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function gmsPoll(id: string) {
    setBusyId(id);
    setGmsRowId(id);
    try {
      const res = await fetch(`/api/migration/${id}/gms/status`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('gms.pollFailed'));
        return;
      }
      setGmsDetail(data as GmsStatus);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function gmsResend(id: string) {
    setBusyId(id);
    setGmsRowId(id);
    try {
      const res = await fetch(`/api/migration/${id}/gms/resend`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('gms.submitFailed'));
        return;
      }
      setGmsDetail(data as GmsStatus);
      showSuccess(t('gms.resent'));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  function phaseLabel(phase: string | null | undefined) {
    if (phase === 'AWAITING') return t('gms.phase.AWAITING');
    if (phase === 'SENT') return t('gms.phase.SENT');
    if (phase === 'REGISTERED') return t('gms.phase.REGISTERED');
    if (phase === 'ERROR') return t('gms.phase.ERROR');
    return t('gms.phase.none');
  }

  const filtered = useMemo(() => {
    const q = debouncedQ.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.guest?.fullName ?? ''} ${r.guestId} ${r.status} ${r.reservationId ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [rows, debouncedQ]);

  async function prefill(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/migration/registrations/${id}/prefill`);
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, t('prefillFailed'));
        return;
      }
      showSuccess(t('prefillOk'));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function submit(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/migration/${id}/submit`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, t('submitFailed'));
        return;
      }
      showSuccess(t('submitOk', { status: data.data?.status ?? data.status ?? 'SUBMITTED' }));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <EregDesk />
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[0.8125rem]">
        <button
          type="button"
          className="rounded bg-[#2980B9] px-3 py-1.5 text-xs text-white"
          onClick={() => setGmsOpen(true)}
        >
          {t('gms.open')}
        </button>
        <span className="text-[#7F8C8D]">
          {gmsSession?.active
            ? t('gms.sessionActive', { email: gmsSession.emailMasked ?? '' })
            : t('gms.sessionInactive')}
        </span>
      </div>
      {gmsOpen ? (
        <ModalShell title={t('gms.dialogTitle')} subtitle={t('gms.dialogSubtitle')} onClose={() => setGmsOpen(false)} closeLabel={tc('close')}>
          <div className="space-y-3">
            <Field
              label={t('gms.mailbox')}
              preset="longText"
              value={mailbox}
              onChange={(e) => setMailbox(e.target.value)}
            />
            <button
              type="button"
              className="rounded border px-2 py-1 text-xs text-[#2980B9]"
              disabled={busyId === 'otp'}
              onClick={() => void requestOtp()}
            >
              {t('gms.requestCode')}
            </button>
            <Field
              label={t('gms.code')}
              preset="code"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
            />
            <button
              type="button"
              className="rounded bg-[#2980B9] px-2 py-1 text-xs text-white disabled:opacity-50"
              disabled={busyId === 'otp' || !challengeId}
              onClick={() => void confirmOtp()}
            >
              {t('gms.confirm')}
            </button>
          </div>
        </ModalShell>
      ) : null}
      <EraListFilterBar
        resetLabel={tc('filterReset')}
        onReset={() => setQ('')}
      >
        <Field
          label={tc('search')}
          preset="longText"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </EraListFilterBar>
      <div className={`${CARD_CONTAINER_CLASS} p-4 text-[0.8125rem]`}>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b text-left text-[#7F8C8D]">
              <th className="py-2 pr-2">{t('guest')}</th>
              <th className="py-2 pr-2">{t('status')}</th>
              <th className="py-2 pr-2">{t('reservation')}</th>
              <th className="py-2 pr-2">{t('created')}</th>
              <th className="py-2">{t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-4 text-[#7F8C8D]">
                  {t('empty')}
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr key={r.id} className="border-b border-[#ECF0F1]">
                  <td className="py-2 pr-2">{r.guest?.fullName ?? r.guestId}</td>
                  <td className="py-2 pr-2">
                    <span className="rounded bg-[#ECF0F1] px-2 py-0.5 text-xs">{r.status}</span>
                    <span className="ml-1 rounded bg-[#EBF5FB] px-2 py-0.5 text-xs text-[#2980B9]">
                      {phaseLabel(r.gmsPhase)}
                    </span>
                  </td>
                  <td className="py-2 pr-2">{r.reservationId ?? '—'}</td>
                  <td className="py-2 pr-2">{bakuDateTimeDisplay(r.createdAt)}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded border px-2 py-1 text-xs text-[#2980B9] disabled:opacity-50"
                        disabled={busyId === r.id}
                        onClick={() => void prefill(r.id)}
                      >
                        {t('prefill')}
                      </button>
                      <button
                        type="button"
                        className="rounded bg-[#2980B9] px-2 py-1 text-xs text-white disabled:opacity-50"
                        disabled={busyId === r.id}
                        onClick={() => void submit(r.id)}
                      >
                        {t('submit')}
                      </button>
                      <button
                        type="button"
                        className="rounded border px-2 py-1 text-xs text-[#2980B9] disabled:opacity-50"
                        disabled={busyId === r.id}
                        onClick={() => void gmsSubmit(r.id)}
                      >
                        {t('gms.send')}
                      </button>
                      <button
                        type="button"
                        className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                        disabled={busyId === r.id}
                        onClick={() => void gmsPoll(r.id)}
                      >
                        {t('gms.poll')}
                      </button>
                      <button
                        type="button"
                        className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                        disabled={busyId === r.id}
                        onClick={() => void gmsResend(r.id)}
                      >
                        {t('gms.resend')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {gmsDetail && gmsRowId ? (
          <div className="mt-4 border-t border-[#ECF0F1] pt-3">
            <p className="font-medium">{t('gms.historyTitle', { phase: phaseLabel(gmsDetail.phase) })}</p>
            <ul className="mt-2 space-y-1 text-xs text-[#34495E]">
              {gmsDetail.history.map((entry, index) => (
                <li key={`${entry.at}-${index}`}>
                  {bakuDateTimeDisplay(entry.at)} — {phaseLabel(entry.phase)}
                  {entry.note ? ` (${entry.note})` : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </>
  );
}
