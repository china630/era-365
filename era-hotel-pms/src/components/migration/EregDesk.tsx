'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Field, FieldSelect, MODAL_CHECKBOX_CLASS, ModalShell, showApiError, showSuccess } from '@era/satellite-kit/ui';
import { bakuDateDisplay, todayBakuYmd } from '@era/satellite-kit/time';
import type { GmsWindowAssessment } from '@/lib/migration/gms-service-hours';
import HotelModuleUpgradeBanner from '@/components/HotelModuleUpgradeBanner';
import type { EregDraft } from '@/lib/migration/ereg-payload';

type QueueRow = {
  id: string;
  registrationId: string | null;
  localOnly?: boolean;
  eregStatus: string | null;
  guestName: string;
  documentNumber: string | null;
  portalAppNumber: string | null;
  portalRegistrationId: string | null;
  validUntil: string | null;
  daysRemain: number | null;
  rejectionReason: string | null;
  needsTermination: boolean;
  missingPassportScan: boolean;
  deadlineDaysLeft: number | null;
  deadlineOverdue: boolean;
  inHouse: boolean;
};

type SessionView = {
  signedIn: boolean;
  twoFactorPending: boolean;
  expiresAt: string | null;
  pollIntervalMinutes?: number;
  serviceWindow?: GmsWindowAssessment;
};

const TABS = ['new', 'waiting', 'confirmed', 'rejected', 'archive'] as const;
type Tab = (typeof TABS)[number];
type Confirm =
  | { kind: 'send'; id: string }
  | { kind: 'batch' }
  | { kind: 'terminate'; id: string }
  | { kind: 'cancel'; id: string }
  | { kind: 'edit'; id: string };

export function EregDesk() {
  const t = useTranslations('migration');
  const tc = useTranslations('common');
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [tab, setTab] = useState<Tab>('new');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [onPortal, setOnPortal] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [history, setHistory] = useState<{ id: string; lines: Array<{ id: string; fromStatus: string | null; toStatus: string; seenAt: string; rejectionReason: string | null }> } | null>(null);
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
    params.set('tab', tab);
    if (q.trim()) params.set('q', q.trim());
    const res = await fetch(`/api/migration/ereg/applications?${params.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setRows(Array.isArray(data) ? data : []);
  }, [q, tab, t]);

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

  const poll = useCallback(async (force: boolean) => {
    const res = await fetch('/api/migration/ereg/poll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('ereg.pollFailed'));
      return;
    }
    setSessionExpired(Boolean(data.sessionExpired));
    if (data.serviceWindow) setWindowView(data.serviceWindow);
    if (data.kind === 'polled') await load();
  }, [load, t]);

  useEffect(() => {
    if (!session?.signedIn) return;
    const minutes = session.pollIntervalMinutes && session.pollIntervalMinutes >= 5 ? session.pollIntervalMinutes : 15;
    const timer = setInterval(() => { void poll(false); }, minutes * 60_000);
    return () => clearInterval(timer);
  }, [poll, session?.pollIntervalMinutes, session?.signedIn]);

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
      setOnPortal(Boolean(data.portalAppNumber || data.portalRegistrationId));
      setDraft(data.draft as EregDraft);
    });
  }

  function patch<K extends keyof EregDraft>(key: K, value: EregDraft[K]) {
    setDraft((row) => (row ? { ...row, [key]: value } : row));
  }

  async function applyConfirm() {
    if (!confirm) return;
    const action = confirm;
    setConfirm(null);
    if (action.kind === 'batch') {
      await run('batch', async () => {
        const res = await fetch('/api/migration/ereg/send-queued', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: picked }),
        });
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
        setPicked([]);
        showSuccess(t('ereg.batchSent', { count: Number(data.sent ?? 0) }));
        await load();
      });
      return;
    }
    if (action.kind === 'edit') {
      if (!draft || draftId !== action.id) return;
      await run(action.id, async () => {
        const saved = await fetch(`/api/migration/ereg/applications/${action.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(draft),
        });
        const savedBody = await saved.json().catch(() => ({}));
        if (!saved.ok) {
          showApiError(savedBody, t('ereg.draftFailed'));
          return;
        }
        if (!onPortal) {
          showSuccess(t('ereg.draftSaved'));
          return;
        }
        const res = await fetch(`/api/migration/ereg/applications/${action.id}/edit`, { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (data.informational) {
          setQuiet(true);
          if (data.serviceWindow) setWindowView(data.serviceWindow);
          return;
        }
        if (!res.ok) showApiError(data, t('ereg.editFailed'));
        else {
          showSuccess(t('ereg.edited'));
          await load();
        }
      });
      return;
    }
    await run(action.id, async () => {
      const path = action.kind === 'send' ? 'send' : action.kind === 'terminate' ? 'terminate' : 'cancel';
      const res = await fetch(`/api/migration/ereg/applications/${action.id}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: action.kind === 'terminate' ? JSON.stringify({ terminationDate: todayBakuYmd() }) : '{}',
      });
      const data = await res.json().catch(() => ({}));
      if (data.informational) {
        setQuiet(true);
        if (data.serviceWindow) setWindowView(data.serviceWindow);
        return;
      }
      if (!res.ok) {
        showApiError(data, t(action.kind === 'send' ? 'ereg.sendFailed' : action.kind === 'terminate' ? 'ereg.terminateFailed' : 'ereg.cancelFailed'));
        return;
      }
      showSuccess(t(action.kind === 'send' ? 'ereg.sent' : action.kind === 'terminate' ? 'ereg.terminated' : 'ereg.cancelled'));
      await load();
    });
  }

  const visible = rows.slice((page - 1) * pageSize, page * pageSize);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));

  return (
    <div className="mb-4 space-y-3">
      <HotelModuleUpgradeBanner moduleKey="hotel_migration_pro" moduleLabelKey="migrationModule" />
      <div className="rounded border border-[#ECF0F1] p-3 text-[0.8125rem]">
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
        {sessionExpired ? (
          <p className="m-0 mt-2 rounded border border-[#D5D8DC] bg-[#F8F9F9] px-3 py-2 text-[#1A5276]" role="status">
            {t('ereg.sessionExpiredBanner')}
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
            disabled={busy != null || !session?.signedIn || tab !== 'new' || picked.length === 0}
            title={session?.signedIn ? t('ereg.batchSend') : t('ereg.batchSendLocked')}
            onClick={() => setConfirm({ kind: 'batch' })}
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
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy != null} onClick={() => void poll(true)}>
            {t('ereg.poll')}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            className={`rounded border px-2 py-1 text-xs ${tab === item ? 'border-[#2980B9] bg-[#EAF6FB] text-[#1A5276]' : ''}`}
            onClick={() => { setTab(item); setPage(1); setPicked([]); }}
          >
            {t(`ereg.tabs.${item}`)}
          </button>
        ))}
        <Field label={t('ereg.search')} preset="longText" value={q} onChange={(e) => setQ(e.target.value)} />
        <FieldSelect label={t('ereg.pageSize')} preset="select" value={String(pageSize)} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
          {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
        </FieldSelect>
        <button type="button" className="self-end rounded border px-2 py-1 text-xs" onClick={() => void load()}>{tc('search')}</button>
      </div>
      <table className="w-full border-collapse text-[0.8125rem]">
        <thead>
          <tr className="border-b text-left text-[#7F8C8D]">
            <th className="py-2 pr-2" />
            <th className="py-2 pr-2">{t('guest')}</th>
            <th className="py-2 pr-2">{t('ereg.documentNumber')}</th>
            <th className="py-2 pr-2">{t('ereg.funnel')}</th>
            <th className="py-2 pr-2">{t('ereg.deadline')}</th>
            <th className="py-2 pr-2">{t('ereg.registrationId')}</th>
            <th className="py-2">{t('actions')}</th>
          </tr>
        </thead>
        <tbody>
          {visible.length === 0 ? (
            <tr><td colSpan={7} className="py-3 text-[#7F8C8D]">{t('ereg.empty')}</td></tr>
          ) : visible.map((row) => {
            const canPick = tab === 'new' && row.eregStatus === 'TO_SEND' && !row.missingPassportScan && !row.localOnly;
            return (
            <tr key={row.id} className={`border-b border-[#ECF0F1] ${row.needsTermination ? 'bg-amber-50' : ''}`}>
              <td className="py-2 pr-2">
                {tab === 'new' ? (
                  <input
                    type="checkbox"
                    className={MODAL_CHECKBOX_CLASS}
                    checked={picked.includes(row.id)}
                    disabled={!canPick}
                    title={row.missingPassportScan ? t('ereg.noPassportScan') : t('ereg.batchSend')}
                    onChange={(e) => setPicked((current) => e.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))}
                  />
                ) : null}
              </td>
              <td className="py-2 pr-2">
                {row.guestName}
                {row.missingPassportScan ? <span className="ml-1 text-red-700">{t('ereg.noPassportScan')}</span> : null}
                {!row.inHouse && row.needsTermination ? <span className="ml-1 text-[#B9770E]">{t('ereg.status.NEEDS_TERMINATION')}</span> : null}
              </td>
              <td className="py-2 pr-2">{row.documentNumber ?? '—'}</td>
              <td className="py-2 pr-2">
                {row.eregStatus ? t(`ereg.status.${row.eregStatus}`) : t('ereg.status.TO_SEND')}
                {row.rejectionReason ? <span className="ml-1 text-red-700">{row.rejectionReason}</span> : null}
              </td>
              <td className="py-2 pr-2">
                {row.deadlineDaysLeft == null ? '—' : row.deadlineOverdue
                  ? t('ereg.deadlineOverdue', { days: Math.abs(row.deadlineDaysLeft) })
                  : t('ereg.deadlineLeft', { days: row.deadlineDaysLeft })}
              </td>
              <td className="py-2 pr-2">{row.portalAppNumber ?? row.portalRegistrationId ?? '—'}</td>
              <td className="py-2">
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id || row.localOnly} title={row.localOnly ? t('ereg.sendLocked') : t('ereg.open')} onClick={() => void openDraft(row.id)}>{t('ereg.open')}</button>
                  <button type="button" className="rounded bg-[#2980B9] px-2 py-1 text-xs text-white disabled:opacity-50" disabled={busy === row.id || row.eregStatus !== 'TO_SEND' || row.missingPassportScan || row.localOnly} title={row.missingPassportScan ? t('ereg.noPassportScan') : row.eregStatus === 'TO_SEND' ? t('ereg.send') : t('ereg.sendLocked')} onClick={() => setConfirm({ kind: 'send', id: row.id })}>{t('ereg.send')}</button>
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id || row.localOnly} onClick={() => setConfirm({ kind: 'terminate', id: row.id })}>{t('ereg.terminate')}</button>
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id || row.localOnly} onClick={() => setConfirm({ kind: 'cancel', id: row.id })}>{t('ereg.cancel')}</button>
                  <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy === row.id || row.localOnly} onClick={() => void run(row.id, async () => {
                    const res = await fetch(`/api/migration/ereg/applications/${row.id}/history`);
                    const data = await res.json().catch(() => ([]));
                    if (!res.ok) showApiError(data, t('ereg.historyFailed'));
                    else setHistory({ id: row.id, lines: Array.isArray(data) ? data : [] });
                  })}>{t('ereg.history')}</button>
                </div>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex items-center gap-2 text-xs text-[#7F8C8D]">
        <button type="button" className="rounded border px-2 py-1" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>{t('ereg.pagePrev')}</button>
        <span>{page} / {pages}</span>
        <button type="button" className="rounded border px-2 py-1" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>{t('ereg.pageNext')}</button>
      </div>
      {draft && draftId ? (
        <ModalShell title={t('ereg.formTitle')} subtitle={t('ereg.formSubtitle')} onClose={() => { setDraft(null); setDraftId(null); }} closeLabel={tc('close')}>
          <div className="grid gap-2 text-[0.8125rem] md:grid-cols-2">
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
              <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={draft.hasVisa} onChange={(e) => patch('hasVisa', e.target.checked)} />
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
            <button type="button" className="rounded bg-[#2980B9] px-3 py-1.5 text-xs text-white" onClick={() => setConfirm({ kind: 'edit', id: draftId })}>{onPortal ? t('ereg.edit') : t('ereg.saveDraft')}</button>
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
      {confirm ? (
        <ModalShell title={t('ereg.confirmTitle')} onClose={() => setConfirm(null)} closeLabel={tc('close')}>
          <p className="m-0 text-[0.8125rem]">
            {confirm.kind === 'send' ? t('ereg.confirmSend') : confirm.kind === 'batch' ? t('ereg.confirmBatch') : confirm.kind === 'terminate' ? t('ereg.confirmTerminate') : confirm.kind === 'cancel' ? t('ereg.confirmCancel') : t('ereg.confirmEdit')}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="rounded bg-[#2980B9] px-3 py-1.5 text-xs text-white" onClick={() => void applyConfirm()}>{t('ereg.confirmYes')}</button>
            <button type="button" className="rounded border px-3 py-1.5 text-xs" onClick={() => setConfirm(null)}>{t('ereg.confirmNo')}</button>
          </div>
        </ModalShell>
      ) : null}
      {history ? (
        <ModalShell title={t('ereg.history')} onClose={() => setHistory(null)} closeLabel={tc('close')}>
          {history.lines.length === 0 ? <p className="m-0 text-[0.8125rem] text-[#7F8C8D]">{t('ereg.historyEmpty')}</p> : (
            <ul className="m-0 list-none space-y-1 p-0 text-[0.8125rem]">
              {history.lines.map((line) => (
                <li key={line.id}>
                  {(line.fromStatus ? t(`ereg.status.${line.fromStatus}`) : '—')} → {t(`ereg.status.${line.toStatus}`)} · {bakuDateDisplay(line.seenAt)}
                  {line.rejectionReason ? <span className="text-red-700"> · {line.rejectionReason}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </ModalShell>
      ) : null}
    </div>
  );
}
