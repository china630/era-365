'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

type View = {
  status: 'AWAITING' | 'COMPLETED';
  citizenship: string | null;
  arrivalTime: string | null;
  documentLast4: string | null;
};

export default function PublicOnlineCheckInPage() {
  const t = useTranslations('onlineCheckIn');
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    documentType: 'PASSPORT',
    documentNumber: '',
    birthDate: '',
    citizenship: '',
    arrivalTime: '14:00',
    rulesAccepted: false,
    fileName: '',
    mimeType: '',
    byteLength: '',
  });

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch(`/api/public/online-checkin/${encodeURIComponent(token)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(t('notFound'));
      setView(null);
      return;
    }
    setView(data as View);
  }, [t, token]);

  useEffect(() => {
    if (!token) return;
    void load();
  }, [token, load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const documentMeta =
        form.fileName && form.mimeType && form.byteLength
          ? {
              fileName: form.fileName,
              mimeType: form.mimeType,
              byteLength: Number(form.byteLength),
            }
          : undefined;
      const res = await fetch(`/api/public/online-checkin/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: form.documentType,
          documentNumber: form.documentNumber,
          birthDate: form.birthDate,
          citizenship: form.citizenship,
          arrivalTime: form.arrivalTime,
          rulesAccepted: form.rulesAccepted,
          documentMeta,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : t('submitFailed'));
        return;
      }
      setView(data as View);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md px-4 py-6 text-[16px] text-[#2C3E50]">
      <h1 className="text-xl font-semibold">{t('publicTitle')}</h1>
      <p className="mt-1 text-[14px] text-[#7F8C8D]">{t('publicSubtitle')}</p>
      {view?.status === 'COMPLETED' ? (
        <p className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-[14px]">
          {t('publicDone', { last4: view.documentLast4 ?? '—' })}
        </p>
      ) : (
        <form className="mt-6 space-y-3" onSubmit={(e) => void submit(e)}>
          <label className="block text-[14px]">
            {t('documentType')}
            <select
              className="mt-1 w-full rounded border border-[#D5DADF] px-3 py-2"
              value={form.documentType}
              onChange={(e) => setForm({ ...form, documentType: e.target.value })}
            >
              <option value="PASSPORT">{t('passport')}</option>
              <option value="ID">{t('idCard')}</option>
            </select>
          </label>
          <label className="block text-[14px]">
            {t('documentNumber')}
            <input
              className="mt-1 w-full rounded border border-[#D5DADF] px-3 py-2"
              value={form.documentNumber}
              autoComplete="off"
              onChange={(e) => setForm({ ...form, documentNumber: e.target.value })}
              required
            />
          </label>
          <label className="block text-[14px]">
            {t('birthDate')}
            <input
              type="date"
              className="mt-1 w-full rounded border border-[#D5DADF] px-3 py-2"
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
              required
            />
          </label>
          <label className="block text-[14px]">
            {t('citizenship')}
            <input
              className="mt-1 w-full rounded border border-[#D5DADF] px-3 py-2 uppercase"
              value={form.citizenship}
              maxLength={3}
              onChange={(e) => setForm({ ...form, citizenship: e.target.value.toUpperCase() })}
              required
            />
          </label>
          <label className="block text-[14px]">
            {t('arrivalTime')}
            <input
              type="time"
              className="mt-1 w-full rounded border border-[#D5DADF] px-3 py-2"
              value={form.arrivalTime}
              onChange={(e) => setForm({ ...form, arrivalTime: e.target.value })}
              required
            />
          </label>
          <label className="block text-[14px]">
            {t('documentFile')}
            <input
              type="file"
              accept="image/*,.pdf"
              className="mt-1 w-full text-[14px]"
              onChange={(e) => {
                const file = e.target.files?.[0];
                setForm({
                  ...form,
                  fileName: file?.name ?? '',
                  mimeType: file?.type ?? '',
                  byteLength: file ? String(file.size) : '',
                });
              }}
            />
          </label>
          <label className="flex items-start gap-2 text-[14px]">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.rulesAccepted}
              onChange={(e) => setForm({ ...form, rulesAccepted: e.target.checked })}
            />
            <span>{t('rules')}</span>
          </label>
          {error ? <p className="text-[14px] text-red-700">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded border border-[#D5DADF] px-3 py-2 text-[14px]"
              onClick={() => void load()}
            >
              {t('refresh')}
            </button>
            <button
              type="submit"
              className="rounded bg-[#2980B9] px-3 py-2 text-[14px] text-white disabled:opacity-50"
              disabled={busy}
            >
              {t('submit')}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
