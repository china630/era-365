'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  Field,
  MODAL_CHECKBOX_CLASS,
  MODAL_INPUT_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';

type Settings = {
  provider: 'MOCK' | 'KAPITAL' | 'ABB' | 'PASHA';
  enabled: boolean;
  credentialsConfigured: boolean;
  liveStub: boolean;
};

const PROVIDERS = ['MOCK', 'KAPITAL', 'ABB', 'PASHA'] as const;

export function PaymentProviderSettings() {
  const t = useTranslations('guestPayments');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [credentials, setCredentials] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/payments/provider');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setSettings(data as Settings);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!settings) return;
    setBusy(true);
    try {
      const body: { provider: string; enabled: boolean; credentials?: string } = {
        provider: settings.provider,
        enabled: settings.enabled,
      };
      if (settings.provider !== 'MOCK' && credentials.trim()) body.credentials = credentials.trim();
      const res = await fetch('/api/admin/payments/provider', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('saveFailed'));
        return;
      }
      setSettings(data as Settings);
      setCredentials('');
      showSuccess(t('saved'));
    } finally {
      setBusy(false);
    }
  }

  const providerLabel = {
    MOCK: t('providerMock'),
    KAPITAL: t('providerKapital'),
    ABB: t('providerAbb'),
    PASHA: t('providerPasha'),
  };

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div className={`${CARD_CONTAINER_CLASS} max-w-3xl space-y-3 p-4 text-[0.8125rem]`}>
        <label className="block">
          <span className="mb-1 block">{t('provider')}</span>
          <select
            className={MODAL_INPUT_CLASS}
            value={settings?.provider ?? 'MOCK'}
            onChange={(event) =>
              setSettings((prev) => (prev ? { ...prev, provider: event.target.value as Settings['provider'] } : prev))
            }
          >
            {PROVIDERS.map((provider) => (
              <option key={provider} value={provider}>
                {providerLabel[provider]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className={MODAL_CHECKBOX_CLASS}
            checked={settings?.enabled ?? true}
            onChange={(event) => setSettings((prev) => (prev ? { ...prev, enabled: event.target.checked } : prev))}
          />
          {t('enabled')}
        </label>
        {settings?.provider !== 'MOCK' ? (
          <Field
            label={t('credentials')}
            preset="shortText"
            type="password"
            autoComplete="off"
            value={credentials}
            onChange={(event) => setCredentials(event.target.value)}
          />
        ) : null}
        <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t('credentialsHint')}</p>
        <p className={`m-0 ${TEXT_MUTED_CLASS}`}>
          {settings?.credentialsConfigured ? t('credentialsConfigured') : t('credentialsMissing')}
        </p>
        <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t('stubWarning')}</p>
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy || !settings} onClick={() => void save()}>
          {t('save')}
        </button>
      </div>
    </>
  );
}
