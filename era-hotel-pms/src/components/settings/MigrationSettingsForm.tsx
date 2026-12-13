'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CARD_CONTAINER_CLASS, Field, PageHeader, showApiError, showSuccess } from '@era/satellite-kit/ui';
import HotelModuleUpgradeBanner from '@/components/HotelModuleUpgradeBanner';

type View = {
  username: string;
  passwordSet: boolean;
  portalAddressId: string;
  portalAddressLabel: string;
  stayPeriodDays: number;
  arrivalReasonCode: string;
  applicantPersonCode: string;
  notificationLanguage: string;
};

const EMPTY: View = {
  username: '',
  passwordSet: false,
  portalAddressId: '',
  portalAddressLabel: '',
  stayPeriodDays: 90,
  arrivalReasonCode: '9',
  applicantPersonCode: '2',
  notificationLanguage: '1',
};

export function MigrationSettingsForm() {
  const t = useTranslations('migration');
  const [form, setForm] = useState<View>(EMPTY);
  const [password, setPassword] = useState('');
  const [addresses, setAddresses] = useState<Array<{ id: string; label: string }>>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/migration/ereg/settings');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setForm({ ...EMPTY, ...data });
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    try {
      const res = await fetch('/api/migration/ereg/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.username,
          password: password || undefined,
          portalAddressId: form.portalAddressId,
          portalAddressLabel: form.portalAddressLabel,
          stayPeriodDays: form.stayPeriodDays,
          arrivalReasonCode: form.arrivalReasonCode,
          applicantPersonCode: form.applicantPersonCode,
          notificationLanguage: form.notificationLanguage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('ereg.settingsSaveFailed'));
        return;
      }
      setPassword('');
      setForm({ ...EMPTY, ...data });
      showSuccess(t('ereg.settingsSaved'));
    } finally {
      setBusy(false);
    }
  }

  async function loadAddresses() {
    setBusy(true);
    try {
      const res = await fetch('/api/migration/ereg/addresses');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('ereg.addressesFailed'));
        return;
      }
      setAddresses(Array.isArray(data) ? data : []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t('ereg.settingsTitle')} subtitle={t('ereg.settingsSubtitle')} />
      <HotelModuleUpgradeBanner moduleKey="hotel_migration_pro" moduleLabelKey="migrationModule" />
      <div className={`${CARD_CONTAINER_CLASS} max-w-3xl space-y-3 p-4 text-[13px]`}>
        <Field label={t('ereg.username')} preset="longText" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <Field
          label={form.passwordSet ? t('ereg.passwordSet') : t('ereg.password')}
          preset="longText"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field label={t('ereg.addressId')} preset="code" value={form.portalAddressId} onChange={(e) => setForm({ ...form, portalAddressId: e.target.value })} />
        <div className="flex flex-wrap items-end gap-2">
          <button type="button" className="rounded border px-2 py-1 text-xs" disabled={busy} title={t('ereg.loadAddresses')} onClick={() => void loadAddresses()}>
            {t('ereg.loadAddresses')}
          </button>
          {addresses.length > 0 ? (
            <label className="flex flex-col gap-1">
              {t('ereg.addressPick')}
              <select
                className="rounded border px-2 py-1"
                value={form.portalAddressId}
                onChange={(e) => {
                  const id = e.target.value;
                  const label = addresses.find((row) => row.id === id)?.label ?? '';
                  setForm({ ...form, portalAddressId: id, portalAddressLabel: label });
                }}
              >
                <option value="">{t('ereg.addressManual')}</option>
                {addresses.map((row) => (
                  <option key={row.id} value={row.id}>{row.label}</option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <Field label={t('ereg.stayPeriod')} preset="code" value={String(form.stayPeriodDays)} onChange={(e) => setForm({ ...form, stayPeriodDays: Number(e.target.value) || 90 })} />
        <Field label={t('ereg.arrivalReason')} preset="code" value={form.arrivalReasonCode} onChange={(e) => setForm({ ...form, arrivalReasonCode: e.target.value })} />
        <p className="m-0 text-[#7F8C8D]">{t('ereg.arrivalHint')}</p>
        <Field label={t('ereg.applicant')} preset="code" value={form.applicantPersonCode} onChange={(e) => setForm({ ...form, applicantPersonCode: e.target.value })} />
        <label className="flex flex-col gap-1">
          {t('ereg.language')}
          <select className="rounded border px-2 py-1" value={form.notificationLanguage} onChange={(e) => setForm({ ...form, notificationLanguage: e.target.value })}>
            <option value="1">{t('ereg.langAz')}</option>
            <option value="2">{t('ereg.langEn')}</option>
            <option value="3">{t('ereg.langRu')}</option>
          </select>
        </label>
        <button type="button" className="rounded bg-[#2980B9] px-3 py-1.5 text-xs text-white disabled:opacity-50" disabled={busy || !form.username.trim()} title={form.username.trim() ? t('ereg.save') : t('ereg.usernameRequired')} onClick={() => void save()}>
          {t('ereg.save')}
        </button>
      </div>
    </>
  );
}
