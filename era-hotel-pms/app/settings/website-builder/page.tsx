'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  Field,
  FieldRow,
  FieldSelect,
  FORM_STACK_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import type { WebsiteBlock, WebsiteBlockId } from '@/lib/hotel-website-content';

type AdminWebsite = {
  hotelWebsiteBuilderEnabled: boolean;
  config: null | {
    slug: string;
    enabled: boolean;
    theme: {
      primaryColor: string;
      accentColor: string;
      font: 'system' | 'serif' | 'sans';
      logoUrl: string;
      phone: string;
      email: string;
      address: string;
    };
    hero: { title: string; subtitle: string; photoUrl: string; ctaLabel: string };
    blocks: WebsiteBlock[];
    restaurant: {
      name: string;
      cuisine: string;
      hours: string;
      description: string;
      photoUrl: string;
      menuUrl: string;
      reservationUrl: string;
      dishes: string[];
    };
    ota: { mode: 'internal' | 'external'; bookingUrl: string };
  };
};

export default function WebsiteBuilderPage() {
  const t = useTranslations('websiteBuilder');
  const [data, setData] = useState<AdminWebsite | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/website');
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(body, t('loadFailed'));
      return;
    }
    setData(body as AdminWebsite);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function enableModule() {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/guest-modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hotelWebsiteBuilderEnabled: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(body, t('saveFailed'));
        return;
      }
      showSuccess(t('enabled'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!data?.config) return;
    setBusy(true);
    try {
      const { slug, enabled, theme, hero, blocks, restaurant, ota } = data.config;
      const res = await fetch('/api/admin/website', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          enabled,
          theme: { ...theme, socials: [] },
          hero,
          blocks,
          restaurant: { ...restaurant, dishes: restaurant.dishes.filter(Boolean) },
          ota,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(body, t('saveFailed'));
        return;
      }
      showSuccess(t('saved'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  function moveBlock(id: WebsiteBlockId, dir: -1 | 1) {
    setData((prev) => {
      if (!prev?.config) return prev;
      const blocks = [...prev.config.blocks];
      const index = blocks.findIndex((block) => block.id === id);
      const next = index + dir;
      if (index < 0 || next < 0 || next >= blocks.length) return prev;
      const [item] = blocks.splice(index, 1);
      blocks.splice(next, 0, item!);
      return { ...prev, config: { ...prev.config, blocks } };
    });
  }

  if (!data) {
    return <PageHeader title={t('title')} subtitle={t('subtitle')} />;
  }

  if (!data.hotelWebsiteBuilderEnabled || !data.config) {
    return (
      <>
        <PageHeader title={t('title')} subtitle={t('subtitle')} />
        <section className={`${CARD_CONTAINER_CLASS} max-w-xl space-y-3 p-4 text-[0.8125rem]`}>
          <p>{t('off')}</p>
          <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void enableModule()}>
            {t('enable')}
          </button>
        </section>
      </>
    );
  }

  const config = data.config;
  const patch = (next: AdminWebsite['config']) => setData({ ...data, config: next });

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <section className={`${CARD_CONTAINER_CLASS} max-w-3xl space-y-4 p-4`}>
        <div className={FORM_STACK_CLASS}>
          <label className="flex items-center gap-2 text-[0.8125rem]">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => patch({ ...config, enabled: e.target.checked })}
            />
            {t('published')}
          </label>
          <Field label={t('slug')} preset="code" value={config.slug} onChange={(e) => patch({ ...config, slug: e.target.value })} />
          <Field label={t('heroTitle')} preset="shortText" value={config.hero.title} onChange={(e) => patch({ ...config, hero: { ...config.hero, title: e.target.value } })} />
          <Field label={t('heroSubtitle')} preset="longText" value={config.hero.subtitle} onChange={(e) => patch({ ...config, hero: { ...config.hero, subtitle: e.target.value } })} />
          <FieldRow cols={2}>
            <Field label={t('primary')} preset="shortText" value={config.theme.primaryColor} onChange={(e) => patch({ ...config, theme: { ...config.theme, primaryColor: e.target.value } })} />
            <Field label={t('accent')} preset="shortText" value={config.theme.accentColor} onChange={(e) => patch({ ...config, theme: { ...config.theme, accentColor: e.target.value } })} />
          </FieldRow>
          <FieldSelect
            label={t('font')}
            preset="selectWide"
            value={config.theme.font}
            onChange={(e) => patch({ ...config, theme: { ...config.theme, font: e.target.value as typeof config.theme.font } })}
          >
            <option value="system">{t('fontSystem')}</option>
            <option value="sans">{t('fontSans')}</option>
            <option value="serif">{t('fontSerif')}</option>
          </FieldSelect>
          <Field label={t('phone')} preset="shortText" value={config.theme.phone} onChange={(e) => patch({ ...config, theme: { ...config.theme, phone: e.target.value } })} />
          <Field label={t('email')} preset="shortText" value={config.theme.email} onChange={(e) => patch({ ...config, theme: { ...config.theme, email: e.target.value } })} />
          <Field label={t('address')} preset="longText" value={config.theme.address} onChange={(e) => patch({ ...config, theme: { ...config.theme, address: e.target.value } })} />
          <div className="space-y-1">
            <p className="text-[0.8125rem] font-medium text-[#34495E]">{t('blocks')}</p>
            {config.blocks.map((block) => (
              <div key={block.id} className="flex items-center gap-2 text-[0.8125rem]">
                <input
                  type="checkbox"
                  checked={block.enabled}
                  onChange={(e) =>
                    patch({
                      ...config,
                      blocks: config.blocks.map((row) => (row.id === block.id ? { ...row, enabled: e.target.checked } : row)),
                    })
                  }
                />
                <span className="flex-1">{t(`block_${block.id}`)}</span>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => moveBlock(block.id, -1)}>
                  {t('up')}
                </button>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => moveBlock(block.id, 1)}>
                  {t('down')}
                </button>
              </div>
            ))}
          </div>
          <Field label={t('restaurantName')} preset="shortText" value={config.restaurant.name} onChange={(e) => patch({ ...config, restaurant: { ...config.restaurant, name: e.target.value } })} />
          <FieldRow cols={2}>
            <Field label={t('cuisine')} preset="shortText" value={config.restaurant.cuisine} onChange={(e) => patch({ ...config, restaurant: { ...config.restaurant, cuisine: e.target.value } })} />
            <Field label={t('hours')} preset="shortText" value={config.restaurant.hours} onChange={(e) => patch({ ...config, restaurant: { ...config.restaurant, hours: e.target.value } })} />
          </FieldRow>
          <Field label={t('restaurantDescription')} preset="longText" value={config.restaurant.description} onChange={(e) => patch({ ...config, restaurant: { ...config.restaurant, description: e.target.value } })} />
          <Field label={t('menuUrl')} preset="longText" value={config.restaurant.menuUrl} onChange={(e) => patch({ ...config, restaurant: { ...config.restaurant, menuUrl: e.target.value } })} />
          <FieldSelect
            label={t('bookingMode')}
            preset="selectWide"
            value={config.ota.mode}
            onChange={(e) => patch({ ...config, ota: { ...config.ota, mode: e.target.value as 'internal' | 'external' } })}
          >
            <option value="internal">{t('modeInternal')}</option>
            <option value="external">{t('modeExternal')}</option>
          </FieldSelect>
          <Field label={t('bookingUrl')} preset="longText" value={config.ota.bookingUrl} onChange={(e) => patch({ ...config, ota: { ...config.ota, bookingUrl: e.target.value } })} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void save()}>
              {t('save')}
            </button>
            <a
              className={`${SECONDARY_BUTTON_CLASS} ${config.enabled ? '' : 'pointer-events-none opacity-50'}`}
              href={config.enabled ? `/site/${config.slug}` : undefined}
              target="_blank"
              rel="noreferrer"
              title={config.enabled ? t('preview') : t('previewDisabled')}
            >
              {t('preview')}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
