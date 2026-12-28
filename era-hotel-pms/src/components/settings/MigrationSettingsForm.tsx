'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CARD_CONTAINER_CLASS, Field, FieldSelect, MODAL_CHECKBOX_CLASS, PageHeader, showApiError, showSuccess } from '@era/satellite-kit/ui';
import HotelModuleUpgradeBanner from '@/components/HotelModuleUpgradeBanner';
import {
  DEFAULT_GMS_SERVICE_HOURS,
  GMS_WEEKDAYS,
  type GmsServiceHours,
  type GmsWeekday,
} from '@/lib/migration/gms-service-hours';

type View = {
  username: string;
  passwordSet: boolean;
  portalAddressId: string;
  portalAddressLabel: string;
  stayPeriodDays: number;
  arrivalReasonCode: string;
  applicantPersonCode: string;
  notificationLanguage: string;
  serviceHours: GmsServiceHours;
  pollIntervalMinutes: number;
  registrationDeadlineDays: number;
  registrationDeadlineKind: 'CALENDAR' | 'WORKING';
  portalPageSize: number;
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
  serviceHours: DEFAULT_GMS_SERVICE_HOURS,
  pollIntervalMinutes: 15,
  registrationDeadlineDays: 15,
  registrationDeadlineKind: 'CALENDAR',
  portalPageSize: 20,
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
          serviceHours: form.serviceHours,
          pollIntervalMinutes: form.pollIntervalMinutes,
          registrationDeadlineDays: form.registrationDeadlineDays,
          registrationDeadlineKind: form.registrationDeadlineKind,
          portalPageSize: form.portalPageSize,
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

  function patchDay(day: GmsWeekday, patch: Partial<GmsServiceHours['days'][GmsWeekday]>) {
    const next = { ...patch };
    if (typeof next.start === 'string') next.start = next.start.slice(0, 5);
    if (typeof next.end === 'string') next.end = next.end.slice(0, 5);
    setForm((current) => ({
      ...current,
      serviceHours: {
        ...current.serviceHours,
        days: {
          ...current.serviceHours.days,
          [day]: { ...current.serviceHours.days[day], ...patch },
        },
      },
    }));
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
      <div className={`${CARD_CONTAINER_CLASS} max-w-3xl space-y-3 p-4 text-[0.8125rem]`}>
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
            <FieldSelect
              label={t('ereg.addressPick')}
              preset="selectWide"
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
            </FieldSelect>
          ) : null}
        </div>
        <Field label={t('ereg.stayPeriod')} preset="code" value={String(form.stayPeriodDays)} onChange={(e) => setForm({ ...form, stayPeriodDays: Number(e.target.value) || 90 })} />
        <Field label={t('ereg.arrivalReason')} preset="code" value={form.arrivalReasonCode} onChange={(e) => setForm({ ...form, arrivalReasonCode: e.target.value })} />
        <p className="m-0 text-[#7F8C8D]">{t('ereg.arrivalHint')}</p>
        <Field label={t('ereg.applicant')} preset="code" value={form.applicantPersonCode} onChange={(e) => setForm({ ...form, applicantPersonCode: e.target.value })} />
        <FieldSelect label={t('ereg.language')} preset="select" value={form.notificationLanguage} onChange={(e) => setForm({ ...form, notificationLanguage: e.target.value })}>
          <option value="1">{t('ereg.langAz')}</option>
          <option value="2">{t('ereg.langEn')}</option>
          <option value="3">{t('ereg.langRu')}</option>
        </FieldSelect>
        <fieldset className="space-y-2 rounded border border-[#ECF0F1] p-3">
          <legend className="px-1 font-medium">{t('ereg.serviceHoursTitle')}</legend>
          <p className="m-0 text-[#7F8C8D]">{t('ereg.serviceHoursHint')}</p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className={MODAL_CHECKBOX_CLASS}
              checked={form.serviceHours.checkEnabled}
              onChange={(e) => setForm({ ...form, serviceHours: { ...form.serviceHours, checkEnabled: e.target.checked } })}
            />
            {t('ereg.serviceHoursCheck')}
          </label>
          <Field
            label={t('ereg.serviceTimeZone')}
            preset="code"
            value={form.serviceHours.timeZone}
            onChange={(e) => setForm({ ...form, serviceHours: { ...form.serviceHours, timeZone: e.target.value } })}
          />
          {GMS_WEEKDAYS.map((day) => (
            <div key={day} className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-36 items-center gap-2">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={form.serviceHours.days[day].enabled}
                  onChange={(e) => patchDay(day, { enabled: e.target.checked })}
                />
                {t(`ereg.weekday.${day}`)}
              </label>
              <Field
                label={t('ereg.serviceStart')}
                preset="time"
                type="time"
                value={form.serviceHours.days[day].start}
                onChange={(e) => patchDay(day, { start: e.target.value })}
              />
              <Field
                label={t('ereg.serviceEnd')}
                preset="time"
                type="time"
                value={form.serviceHours.days[day].end}
                onChange={(e) => patchDay(day, { end: e.target.value })}
              />
            </div>
          ))}
        </fieldset>
        <Field label={t('ereg.pollInterval')} preset="code" value={String(form.pollIntervalMinutes)} onChange={(e) => setForm({ ...form, pollIntervalMinutes: Number(e.target.value) || 15 })} />
        <p className="m-0 text-[#7F8C8D]">{t('ereg.pollIntervalHint')}</p>
        <Field label={t('ereg.deadlineDays')} preset="code" value={String(form.registrationDeadlineDays)} onChange={(e) => setForm({ ...form, registrationDeadlineDays: Number(e.target.value) || 15 })} />
        <FieldSelect label={t('ereg.deadlineKind')} preset="select" value={form.registrationDeadlineKind} onChange={(e) => setForm({ ...form, registrationDeadlineKind: e.target.value === 'WORKING' ? 'WORKING' : 'CALENDAR' })}>
          <option value="CALENDAR">{t('ereg.deadlineCalendar')}</option>
          <option value="WORKING">{t('ereg.deadlineWorking')}</option>
        </FieldSelect>
        <p className="m-0 text-[#7F8C8D]">{t('ereg.deadlineHint')}</p>
        <FieldSelect label={t('ereg.portalPageSize')} preset="select" value={String(form.portalPageSize)} onChange={(e) => setForm({ ...form, portalPageSize: Number(e.target.value) })}>
          {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
        </FieldSelect>
        <button type="button" className="rounded bg-[#2980B9] px-3 py-1.5 text-xs text-white disabled:opacity-50" disabled={busy || !form.username.trim()} title={form.username.trim() ? t('ereg.save') : t('ereg.usernameRequired')} onClick={() => void save()}>
          {t('ereg.save')}
        </button>
      </div>
    </>
  );
}
