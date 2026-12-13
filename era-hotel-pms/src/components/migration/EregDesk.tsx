'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Field, ModalShell, showApiError, showSuccess } from '@era/satellite-kit/ui';
import { bakuDateDisplay, todayBakuYmd } from '@era/satellite-kit/time';
import type { GmsWindowAssessment } from '@/lib/migration/gms-service-hours';
import HotelModuleUpgradeBanner from '@/components/HotelModuleUpgradeBanner';
import type { EregDraft } from '@/lib/migration/ereg-payload';

type QueueRow = {
  id: string;
  eregStatus: string | null;
  guestName: string;
  portalRegistrationId: string | null;
  validUntil: string | null;
  daysRemain: number | null;
  rejectionReason: string | null;
  needsTermination: boolean;
};

type SessionView = {
  signedIn: boolean;
  twoFactorPending: boolean;
  expiresAt: string | null;
  serviceWindow?: GmsWindowAssessment;
};

const STATUSES = ['', 'TO_SEND', 'SUBMITTED', 'ACTIVE', 'REJECTED', 'NEEDS_TERMINATION', 'TERMINATED', 'CANCELLED'] as const;

export function EregDesk() {
  const t = useTranslations('migration');
  const tc = useTranslations('common');
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [session, setSession] = useState<SessionView | null>(null);
  const [captcha, setCaptcha] = useState('');
  const [captchaImage, setCaptchaImage] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EregDraft | null>(null);
  const [notice, setNotice] = useState<{ id: string; html: string } | null>(null);
  const [windowView, setWindowView] = useState<GmsWindowAssessment | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [deferred, setDeferred] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (q.trim()) params.set('q', q.trim());
    const res = await fetch(`/api/migration/ereg/applications?${params.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setRows(Array.isArray(data) ? data : []);
  }, [q, status, t]);

  const loadSession = useCallback(async () => {
    const res = await fetch('/api/migration/ereg/session');
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const view = data as SessionView;
      setSession(view);
      if (view.serviceWindow) setWindowView(view.serviceWindow);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadSession();
  }, [load, loadSession]);

  async function run(id: string, action: () => Promise<void>) {
    setBusy(id);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  }

  async function fetchCaptcha() {
    await run('captcha', async () => {
      const res = await fetch('/api/migration/ereg/captcha?requester=registrationCaptcha');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('ereg.captchaFailed'));
        return;
      }
      setCaptchaImage(typeof data.imageBase64 === 'string' ? data.imageBase64 : '');
    });
  }

  async function requestCode() {
    await run('auth', async () => {
      const res = await fetch('/api/migration/ereg/two-factor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ captcha }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.informational) {
        if (data.informational) {
          setQuiet(true);
          if (data.serviceWindow) setWindowView(data.serviceWindow);
          return;
        }
        showApiError(data, t('ereg.signInFailed'));
        return;
      }
      setQuiet(Boolean(data.needsTwoFactor));
      showSuccess(data.needsTwoFactor ? t('ereg.codeRequested') : t('ereg.signedIn'));
      await loadSession();
    });
  }

  async function resendCode() {
    await run('auth', async () => {
      const res = await fetch('/api/migration/ereg/two-factor/resend', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.informational) {
        if (data.informational) {
          setQuiet(true);
          if (data.serviceWindow) setWindowView(data.serviceWindow);
          return;
        }
        showApiError(data, t('ereg.signInFailed'));
        return;
      }
      setQuiet(true);
      showSuccess(t('ereg.codeRequested'));
      await loadSession();
    });
  }

  async function deferWindow() {
    await run('defer', async () => {
      const res = await fetch('/api/migration/ereg/defer', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('ereg.deferFailed'));
        return;
      }
      setDeferred(true);
      setQuiet(true);
      if (data.serviceWindow) setWindowView(data.serviceWindow);
      await load();
    });
  }

  async function signIn() {
    await run('auth', async () => {
      const res = await fetch('/api/migration/ereg/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ captcha, twoFactorCode: code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.informational) {
        if (data.informational) {
          setQuiet(true);
          if (data.serviceWindow) setWindowView(data.serviceWindow);
          return;
        }
        showApiError(data, t('ereg.signInFailed'));
        return;
      }
      setCode('');
      setQuiet(false);
      setDeferred(false);
      setSession(data as SessionView);
      if (data.serviceWindow) setWindowView(data.serviceWindow);
      showSuccess(t('ereg.signedIn'));
    });
  }

  async function openDraft(id: string) {
    await run(id, async () => {
      const res = await fetch(`/api/migration/ereg/applications/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('prefillFailed'));
        return;
      }
      setDraftId(id);
      setDraft(data.draft as EregDraft);
    });
  }

  function patch<K extends keyof EregDraft>(key: K, value: EregDraft[K]) {
    setDraft((row) => (row ? { ...row, [key]: value } : row));
  }

  return (
    <div className="mb-4 space-y-3">
      <HotelModuleUpgradeBanner moduleKey="hotel_migration_pro" moduleLabelKey="migrationModule" />
      <div className="rounded border border-[#ECF0F1] p-3 text-[13px]">
        <p className="m-0 font-medium">{t('ereg.sessionTitle')}</p>
        <p className="m-0 text-[#7F8C8D]">
          {session?.signedIn ? t('ereg.sessionOn') : session?.twoFactorPending ? t('ereg.sessionCode') : t('ereg.sessionOff')}
        </p>
        {windowView?.outside || quiet || deferred ? (
          <p className="m-0 mt-2 rounded border border-[#D6EAF8] bg-[#EAF6FB] px-3 py-2 text-[#1A5276]" role="status">
            {t('ereg.windowBanner', { next: windowView?.nextOpenLabel ?? t('ereg.windowUnknown') })}
            {' '}
            {t('ereg.queueKept', {
              count: rows.filter((row) => row.eregStatus === 'TO_SEND' || row.eregStatus === 'NEEDS_TERMINATION').length,
            })}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === 'captcha'} onClick={() => void fetchCaptcha()}>
            {t('ereg.captcha')}
          </button>
          {captchaImage ? (
            <img alt={t('ereg.captcha')} className="h-12 border" src={`data:image/png;base64,${captchaImage}`} />
          ) : null}
          <Field label={t('ereg.captchaValue')} preset="code" value={captcha} onChange={(e) => setCaptcha(e.target.value)} />
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === 'auth' || !captcha} title={captcha ? t('ereg.requestCode') : t('ereg.captchaRequired')} onClick={() => void requestCode()}>
            {t('ereg.requestCode')}
          </button>
          <Field label={t('ereg.twoFactor')} preset="code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="button" className="rounded bg-[#2980B9] px-2 py-1 text-xs text-white disabled:opacity-50" disabled={busy === 'auth' || !code} title={code ? t('ereg.signIn') : t('ereg.codeRequired')} onClick={() => void signIn()}>
            {t('ereg.signIn')}
          </button>
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === 'auth'} title={t('ereg.retryTwoFactor')} onClick={() => void resendCode()}>
            {t('ereg.retryTwoFactor')}
          </button>
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === 'defer'} title={t('ereg.deferWindow')} onClick={() => void deferWindow()}>
            {t('ereg.deferWindow')}
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs disabled:opacity-50"
            disabled={busy != null || !session?.signedIn || !rows.some((row) => row.eregStatus === 'TO_SEND')}
            title={session?.signedIn ? t('ereg.batchSend') : t('ereg.batchSendLocked')}
            onClick={() => void run('batch', async () => {
              const res = await fetch('/api/migration/ereg/send-queued', { method: 'POST' });
              const data = await res.json().catch(() => ({}));
              if (data.informational) {
                setQuiet(true);
                if (data.serviceWindow) setWindowView(data.serviceWindow);
                await load();
                return;
              }
              if (!res.ok) {
                showApiError(data, t('ereg.sendFailed'));
                return;
              }
              showSuccess(t('ereg.batchSent', { count: Number(data.sent ?? 0) }));
              await load();
            })}
          >
            {t('ereg.batchSend')}
          </button>
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy != null} onClick={() => void run('sync', async () => {
            const res = await fetch('/api/migration/ereg/catalogs/refresh', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) showApiError(data, t('ereg.catalogFailed'));
            else showSuccess(t('ereg.catalogOk'));
          })}>
            {t('ereg.refreshCatalogs')}
          </button>
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy != null} onClick={() => void run('sync', async () => {
            const res = await fetch('/api/migration/ereg/sync', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) showApiError(data, t('ereg.syncFailed'));
            else {
              showSuccess(t('ereg.syncOk'));
              await load();
            }
          })}>
            {t('ereg.sync')}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="text-[13px]">
          {t('status')}
          <select className="ml-2 rounded border px-2 py-1" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((item) => (
              <option key={item || 'all'} value={item}>{item ? t(`ereg.status.${item}`) : t('ereg.status.all')}</option>
            ))}
          </select>
        </label>
        <Field label={t('ereg.search')} preset="longText" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="self-end rounded border px-2 py-1 text-xs" onClick={() => void load()}>{tc('search')}</button>
      </div>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b text-left text-[#7F8C8D]">
            <th className="py-2 pr-2">{t('guest')}</th>
            <th className="py-2 pr-2">{t('ereg.funnel')}</th>
            <th className="py-2 pr-2">{t('ereg.registrationId')}</th>
            <th className="py-2 pr-2">{t('ereg.validUntil')}</th>
            <th className="py-2">{t('actions')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={5} className="py-3 text-[#7F8C8D]">{t('ereg.empty')}</td></tr>
          ) : rows.map((row) => (
            <tr key={row.id} className={`border-b border-[#ECF0F1] ${row.needsTermination ? 'bg-amber-50' : ''}`}>
              <td className="py-2 pr-2">{row.guestName}</td>
              <td className="py-2 pr-2">
                {row.eregStatus ? t(`ereg.status.${row.eregStatus}`) : '—'}
                {row.rejectionReason ? <span className="ml-1 text-red-700">{row.rejectionReason}</span> : null}
              </td>
              <td className="py-2 pr-2">{row.portalRegistrationId ?? '—'}</td>
              <td className="py-2 pr-2">
                {row.validUntil ? bakuDateDisplay(row.validUntil) : '—'}
                {row.daysRemain != null ? ` (${row.daysRemain})` : ''}
              </td>
              <td className="py-2">
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id} onClick={() => void openDraft(row.id)}>{t('ereg.open')}</button>
                  <button type="button" className="rounded bg-[#2980B9] px-2 py-1 text-xs text-white disabled:opacity-50" disabled={busy === row.id || row.eregStatus !== 'TO_SEND'} title={row.eregStatus === 'TO_SEND' ? t('ereg.send') : t('ereg.sendLocked')} onClick={() => void run(row.id, async () => {
                    const res = await fetch(`/api/migration/ereg/applications/${row.id}/send`, { method: 'POST' });
                    const data = await res.json().catch(() => ({}));
                    if (data.informational) {
                      setQuiet(true);
                      if (data.serviceWindow) setWindowView(data.serviceWindow);
                      return;
                    }
                    if (!res.ok) showApiError(data, t('ereg.sendFailed'));
                    else { showSuccess(t('ereg.sent')); await load(); }
                  })}>{t('ereg.send')}</button>
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id} onClick={() => void run(row.id, async () => {
                    const res = await fetch(`/api/migration/ereg/applications/${row.id}/terminate`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ terminationDate: todayBakuYmd() }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) showApiError(data, t('ereg.terminateFailed'));
                    else { showSuccess(t('ereg.terminated')); await load(); }
                  })}>{t('ereg.terminate')}</button>
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id} onClick={() => void run(row.id, async () => {
                    const res = await fetch(`/api/migration/ereg/applications/${row.id}/cancel`, { method: 'POST' });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) showApiError(data, t('ereg.cancelFailed'));
                    else { showSuccess(t('ereg.cancelled')); await load(); }
                  })}>{t('ereg.cancel')}</button>
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id} onClick={() => void run(row.id, async () => {
                    const res = await fetch(`/api/migration/ereg/applications/${row.id}/notification`);
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) showApiError(data, t('ereg.noticeFailed'));
                    else setNotice({ id: row.id, html: typeof data.html === 'string' ? data.html : '' });
                  })}>{t('ereg.notice')}</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {draft && draftId ? (
        <ModalShell title={t('ereg.formTitle')} subtitle={t('ereg.formSubtitle')} onClose={() => { setDraft(null); setDraftId(null); }} closeLabel={tc('close')}>
          <div className="grid gap-2 text-[13px] md:grid-cols-2">
            <Field label={t('ereg.surname')} preset="longText" value={draft.surname} onChange={(e) => patch('surname', e.target.value)} />
            <Field label={t('ereg.givenName')} preset="longText" value={draft.givenName} onChange={(e) => patch('givenName', e.target.value)} />
            <Field label={t('ereg.documentNumber')} preset="code" value={draft.documentNumber} onChange={(e) => patch('documentNumber', e.target.value)} />
            <Field label={t('ereg.birthDate')} preset="code" value={draft.birthDate} onChange={(e) => patch('birthDate', e.target.value)} />
            <Field label={t('ereg.sex')} preset="code" value={draft.sexCode} onChange={(e) => patch('sexCode', e.target.value)} />
            <Field label={t('ereg.nationality')} preset="code" value={draft.nationalityId} onChange={(e) => patch('nationalityId', e.target.value)} />
            <Field label={t('ereg.birthCountry')} preset="code" value={draft.birthCountryId} onChange={(e) => patch('birthCountryId', e.target.value)} />
            <Field label={t('ereg.livingCountry')} preset="code" value={draft.livingCountryId} onChange={(e) => patch('livingCountryId', e.target.value)} />
            <Field label={t('ereg.fromCountry')} preset="code" value={draft.fromCountryId} onChange={(e) => patch('fromCountryId', e.target.value)} />
            <Field label={t('ereg.arrivalDate')} preset="code" value={draft.arrivalDate} onChange={(e) => patch('arrivalDate', e.target.value)} />
            <Field label={t('ereg.stayPeriod')} preset="code" value={String(draft.stayPeriod)} onChange={(e) => patch('stayPeriod', Number(e.target.value) || 90)} />
            <Field label={t('ereg.arrivalReason')} preset="code" value={draft.arrivalReasonCode} onChange={(e) => patch('arrivalReasonCode', e.target.value)} />
            <Field label={t('ereg.applicant')} preset="code" value={draft.applicantPersonCode} onChange={(e) => patch('applicantPersonCode', e.target.value)} />
            <Field label={t('ereg.language')} preset="code" value={draft.language} onChange={(e) => patch('language', e.target.value)} />
            <Field label={t('ereg.addressId')} preset="code" value={draft.addressId} onChange={(e) => patch('addressId', e.target.value)} />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.hasVisa} onChange={(e) => patch('hasVisa', e.target.checked)} />
              {t('ereg.hasVisa')}
            </label>
            {draft.hasVisa ? (
              <>
                <Field label={t('ereg.visaNumber')} preset="code" value={draft.visaNumber} onChange={(e) => patch('visaNumber', e.target.value)} />
                <Field label={t('ereg.multiplicity')} preset="code" value={draft.multiplicityCode} onChange={(e) => patch('multiplicityCode', e.target.value)} />
                <Field label={t('ereg.visaStay')} preset="code" value={draft.visaDurationOfStay} onChange={(e) => patch('visaDurationOfStay', e.target.value)} />
                <Field label={t('ereg.visaFrom')} preset="code" value={draft.visaIssDate} onChange={(e) => patch('visaIssDate', e.target.value)} />
                <Field label={t('ereg.visaTo')} preset="code" value={draft.visaExpDate} onChange={(e) => patch('visaExpDate', e.target.value)} />
              </>
            ) : null}
            <Field label={t('ereg.comments')} preset="longText" value={draft.comments} onChange={(e) => patch('comments', e.target.value)} />
            <div className="md:col-span-2">
              <p className="m-0 font-medium">{t('ereg.dependants')}</p>
              <button type="button" className="mt-1 rounded border px-2 py-1 text-xs" onClick={() => patch('dependants', [...draft.dependants, { surname: '', givenName: '', birthDate: '', sexCode: '', relationTypeCode: '' }])}>
                {t('ereg.addDependant')}
              </button>
              {draft.dependants.map((row, index) => (
                <div key={index} className="mt-2 grid gap-2 md:grid-cols-5">
                  <Field label={t('ereg.surname')} preset="longText" value={row.surname} onChange={(e) => {
                    const next = [...draft.dependants];
                    next[index] = { ...row, surname: e.target.value };
                    patch('dependants', next);
                  }} />
                  <Field label={t('ereg.givenName')} preset="longText" value={row.givenName} onChange={(e) => {
                    const next = [...draft.dependants];
                    next[index] = { ...row, givenName: e.target.value };
                    patch('dependants', next);
                  }} />
                  <Field label={t('ereg.birthDate')} preset="code" value={row.birthDate} onChange={(e) => {
                    const next = [...draft.dependants];
                    next[index] = { ...row, birthDate: e.target.value };
                    patch('dependants', next);
                  }} />
                  <Field label={t('ereg.sex')} preset="code" value={row.sexCode} onChange={(e) => {
                    const next = [...draft.dependants];
                    next[index] = { ...row, sexCode: e.target.value };
                    patch('dependants', next);
                  }} />
                  <Field label={t('ereg.relation')} preset="code" value={row.relationTypeCode} onChange={(e) => {
                    const next = [...draft.dependants];
                    next[index] = { ...row, relationTypeCode: e.target.value };
                    patch('dependants', next);
                  }} />
                </div>
              ))}
            </div>
            <button type="button" className="rounded bg-[#2980B9] px-3 py-1.5 text-xs text-white" onClick={() => void run(draftId, async () => {
              const res = await fetch(`/api/migration/ereg/applications/${draftId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) showApiError(data, t('ereg.draftFailed'));
              else showSuccess(t('ereg.draftSaved'));
            })}>{t('ereg.saveDraft')}</button>
          </div>
        </ModalShell>
      ) : null}
      {notice != null ? (
        <ModalShell title={t('ereg.notice')} onClose={() => setNotice(null)} closeLabel={tc('close')}>
          <iframe title={t('ereg.notice')} className="h-80 w-full border" sandbox="" srcDoc={notice.html} />
          <button type="button" className="mt-2 rounded border px-2 py-1 text-xs" onClick={() => {
            void fetch(`/api/migration/ereg/applications/${notice.id}/notification/confirm`, { method: 'POST' });
            setNotice(null);
          }}>{t('ereg.noticeSeen')}</button>
        </ModalShell>
      ) : null}
    </div>
  );
}
