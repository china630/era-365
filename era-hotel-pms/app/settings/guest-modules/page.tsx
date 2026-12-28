'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  Field,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';

type Flags = {
  onlineCheckInEnabled: boolean;
  clinicCapacityAlarmEnabled: boolean;
  clinicCapacityAlarmThresholdPct: number;
  hotelWebsiteBuilderEnabled: boolean;
};

export default function GuestModulesPage() {
  const t = useTranslations('guestModules');
  const [flags, setFlags] = useState<Flags | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/guest-modules');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setFlags({
      onlineCheckInEnabled: data.onlineCheckInEnabled === true,
      clinicCapacityAlarmEnabled: data.clinicCapacityAlarmEnabled === true,
      clinicCapacityAlarmThresholdPct: Number(data.clinicCapacityAlarmThresholdPct) || 85,
      hotelWebsiteBuilderEnabled: data.hotelWebsiteBuilderEnabled === true,
    });
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!flags) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/guest-modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(flags),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('saveFailed'));
        return;
      }
      setFlags({
        onlineCheckInEnabled: data.onlineCheckInEnabled === true,
        clinicCapacityAlarmEnabled: data.clinicCapacityAlarmEnabled === true,
        clinicCapacityAlarmThresholdPct: Number(data.clinicCapacityAlarmThresholdPct) || 85,
        hotelWebsiteBuilderEnabled: data.hotelWebsiteBuilderEnabled === true,
      });
      showSuccess(t('saved'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div className={`${CARD_CONTAINER_CLASS} max-w-xl space-y-4 p-4 text-[0.8125rem]`}>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={flags?.onlineCheckInEnabled === true}
            onChange={(e) =>
              setFlags((prev) => (prev ? { ...prev, onlineCheckInEnabled: e.target.checked } : prev))
            }
          />
          <span>
            <span className="font-medium">{t('onlineCheckIn')}</span>
            <span className="mt-1 block text-[#7F8C8D]">{t('onlineCheckInHint')}</span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={flags?.clinicCapacityAlarmEnabled === true}
            onChange={(e) =>
              setFlags((prev) =>
                prev ? { ...prev, clinicCapacityAlarmEnabled: e.target.checked } : prev,
              )
            }
          />
          <span>
            <span className="font-medium">{t('clinicAlarm')}</span>
            <span className="mt-1 block text-[#7F8C8D]">{t('clinicAlarmHint')}</span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={flags?.hotelWebsiteBuilderEnabled === true}
            onChange={(e) =>
              setFlags((prev) => (prev ? { ...prev, hotelWebsiteBuilderEnabled: e.target.checked } : prev))
            }
          />
          <span>
            <span className="font-medium">{t('hotelWebsite')}</span>
            <span className="mt-1 block text-[#7F8C8D]">{t('hotelWebsiteHint')}</span>
          </span>
        </label>
        <Field
          label={t('threshold')}
          preset="count"
          type="number"
          min={1}
          max={100}
          value={flags ? String(flags.clinicCapacityAlarmThresholdPct) : ''}
          onChange={(e) => {
            const n = Number(e.target.value);
            setFlags((prev) =>
              prev ? { ...prev, clinicCapacityAlarmThresholdPct: Number.isFinite(n) ? n : prev.clinicCapacityAlarmThresholdPct } : prev,
            );
          }}
        />
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy || !flags} onClick={() => void save()}>
          {t('save')}
        </button>
      </div>
    </>
  );
}
