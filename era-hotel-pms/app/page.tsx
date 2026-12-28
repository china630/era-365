'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CARD_CONTAINER_CLASS, PageHeader } from '@era/satellite-kit/ui';

const LINKS = [
  { href: '/fo/room-plan', key: 'roomPlan' },
  { href: '/fo/status', key: 'hotelStatus' },
  { href: '/fo/in-house', key: 'inHouse' },
  { href: '/guests', key: 'guests' },
] as const;

/** Summary home at `/`. The shell contract forbids bouncing this route elsewhere. */
export default function HomePage() {
  const t = useTranslations('home');
  const nav = useTranslations('nav');

  return (
    <div>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <nav
        aria-label={t('linksLabel')}
        className={`${CARD_CONTAINER_CLASS} grid gap-2 p-4 sm:grid-cols-2`}
      >
        {LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-lg border border-[#D5DADF] bg-[#F8FAFC] px-3 py-2 text-[0.8125rem] font-medium text-[#2980B9] hover:border-[#2980B9]/40"
          >
            {nav(item.key)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
