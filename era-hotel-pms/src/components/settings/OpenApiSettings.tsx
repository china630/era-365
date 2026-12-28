'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  Field,
  MODAL_CHECKBOX_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { HOTEL_WEBHOOK_EVENTS, OPEN_API_SCOPES } from '@/lib/open-api/catalogue';

type ApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
};

type WebhookRow = {
  id: string;
  name: string;
  url: string;
  secretPrefix: string;
  events: string[];
  isActive: boolean;
};

type DeliveryRow = {
  id: string;
  endpointId: string;
  eventType: string;
  status: string;
  attempts: number;
  httpStatus: number | null;
  lastError: string | null;
  createdAt: string;
};

async function readJson(res: Response) {
  return res.json().catch(() => ({}));
}

export function OpenApiSettings() {
  const t = useTranslations('openApi');
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [hooks, setHooks] = useState<WebhookRow[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [keyName, setKeyName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['rooms:read', 'reservations:read']);
  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [events, setEvents] = useState<string[]>(['reservation.checked_in', 'reservation.checked_out']);
  const [rawKey, setRawKey] = useState('');
  const [rawSecret, setRawSecret] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [keyRes, hookRes, deliveryRes] = await Promise.all([
      fetch('/api/admin/open-api/keys'),
      fetch('/api/admin/open-api/webhooks'),
      fetch('/api/admin/open-api/deliveries'),
    ]);
    const keyData = await readJson(keyRes);
    const hookData = await readJson(hookRes);
    const deliveryData = await readJson(deliveryRes);
    if (!keyRes.ok || !hookRes.ok || !deliveryRes.ok) {
      showApiError(keyData.error ? keyData : hookData, t('loadFailed'));
      return;
    }
    setKeys(Array.isArray(keyData) ? keyData : []);
    setHooks(Array.isArray(hookData) ? hookData : []);
    setDeliveries(Array.isArray(deliveryData) ? deliveryData : []);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(list: string[], value: string, set: (next: string[]) => void) {
    set(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  async function createKey() {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/open-api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: keyName, scopes }),
      });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      setRawKey(typeof data.apiKey === 'string' ? data.apiKey : '');
      setRawSecret('');
      setKeyName('');
      showSuccess(t('keyCreated'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/open-api/keys/${id}/revoke`, { method: 'POST' });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      showSuccess(t('revokedDone'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function createHook() {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/open-api/webhooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: hookName, url: hookUrl, events }),
      });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      setRawSecret(typeof data.signingSecret === 'string' ? data.signingSecret : '');
      setRawKey('');
      setHookName('');
      setHookUrl('');
      showSuccess(t('webhookCreated'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function patchHook(id: string, isActive: boolean) {
    const res = await fetch(`/api/admin/open-api/webhooks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
    const data = await readJson(res);
    if (!res.ok) {
      showApiError(data, t('actionFailed'));
      return;
    }
    await load();
  }

  async function rotate(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/open-api/webhooks/${id}/rotate-secret`, { method: 'POST' });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      setRawSecret(typeof data.signingSecret === 'string' ? data.signingSecret : '');
      setRawKey('');
      showSuccess(t('rotated'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function sendTest(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/open-api/webhooks/${id}/test`, { method: 'POST' });
      const data = await readJson(res);
      if (!res.ok) {
        showApiError(data, t('actionFailed'));
        return;
      }
      showSuccess(t('testQueued'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function retry(id: string) {
    const res = await fetch(`/api/admin/open-api/deliveries/${id}/retry`, { method: 'POST' });
    const data = await readJson(res);
    if (!res.ok) {
      showApiError(data, t('actionFailed'));
      return;
    }
    showSuccess(t('retried'));
    await load();
  }

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      {rawKey ? (
        <div className={`${CARD_CONTAINER_CLASS} mb-4 max-w-3xl p-4`}>
          <p className="mb-2 text-[0.8125rem] font-medium">{t('rawKeyOnce')}</p>
          <Field label={t('rawKeyOnce')} preset="longText" readOnly value={rawKey} />
        </div>
      ) : null}
      {rawSecret ? (
        <div className={`${CARD_CONTAINER_CLASS} mb-4 max-w-3xl p-4`}>
          <p className="mb-2 text-[0.8125rem] font-medium">{t('secretOnce')}</p>
          <Field label={t('secretOnce')} preset="longText" readOnly value={rawSecret} />
        </div>
      ) : null}
      <div className={`${CARD_CONTAINER_CLASS} mb-4 max-w-3xl space-y-3 p-4 text-[0.8125rem]`}>
        <h2 className="font-medium">{t('keysTitle')}</h2>
        <Field label={t('name')} preset="shortText" value={keyName} onChange={(e) => setKeyName(e.target.value)} />
        <div className="grid gap-2 sm:grid-cols-2">
          {OPEN_API_SCOPES.map((scope) => (
            <label key={scope} className="flex items-center gap-2">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={scopes.includes(scope)}
                onChange={() => toggle(scopes, scope, setScopes)}
              />
              <span>{t(`scope.${scope.replace(':', '_')}`)}</span>
            </label>
          ))}
        </div>
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy || !keyName.trim()} onClick={() => void createKey()}>
          {t('createKey')}
        </button>
        {keys.length === 0 ? <p className={TEXT_MUTED_CLASS}>{t('emptyKeys')}</p> : null}
        {keys.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
            <div>
              <div className="font-medium">{row.name}</div>
              <div className={TEXT_MUTED_CLASS}>
                {row.keyPrefix}… · {row.isActive ? t('active') : t('revoked')}
              </div>
            </div>
            {row.isActive ? (
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void revoke(row.id)}>
                {t('revoke')}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <div className={`${CARD_CONTAINER_CLASS} mb-4 max-w-3xl space-y-3 p-4 text-[0.8125rem]`}>
        <h2 className="font-medium">{t('webhooksTitle')}</h2>
        <Field label={t('name')} preset="shortText" value={hookName} onChange={(e) => setHookName(e.target.value)} />
        <Field label={t('url')} preset="longText" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} />
        <div className="grid gap-2 sm:grid-cols-2">
          {HOTEL_WEBHOOK_EVENTS.map((event) => (
            <label key={event} className="flex items-center gap-2">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={events.includes(event)}
                onChange={() => toggle(events, event, setEvents)}
              />
              <span>{t(`event.${event.replace(/\./g, '_')}`)}</span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy || !hookName.trim() || !hookUrl.trim()}
          onClick={() => void createHook()}
        >
          {t('createWebhook')}
        </button>
        {hooks.length === 0 ? <p className={TEXT_MUTED_CLASS}>{t('emptyWebhooks')}</p> : null}
        {hooks.map((row) => (
          <div key={row.id} className="space-y-2 border-t pt-2">
            <div className="font-medium">{row.name}</div>
            <div className={TEXT_MUTED_CLASS}>
              {row.url} · {row.secretPrefix}…
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void patchHook(row.id, !row.isActive)}>
                {row.isActive ? t('disable') : t('enable')}
              </button>
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void rotate(row.id)}>
                {t('rotate')}
              </button>
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void sendTest(row.id)}>
                {t('sendTest')}
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className={`${CARD_CONTAINER_CLASS} max-w-3xl space-y-2 p-4 text-[0.8125rem]`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-medium">{t('deliveriesTitle')}</h2>
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void load()}>
            {t('refresh')}
          </button>
        </div>
        {deliveries.length === 0 ? <p className={TEXT_MUTED_CLASS}>{t('emptyDeliveries')}</p> : null}
        {deliveries.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
            <div>
              <div>
                {row.eventType} · {row.status}
                {row.httpStatus ? ` · ${row.httpStatus}` : ''} · {t('attempts')} {row.attempts}
              </div>
              {row.lastError ? <div className={TEXT_MUTED_CLASS}>{row.lastError}</div> : null}
            </div>
            {row.status === 'FAILED' || row.status === 'DEAD' ? (
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void retry(row.id)}>
                {t('retry')}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}
