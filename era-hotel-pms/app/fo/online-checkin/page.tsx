'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CARD_CONTAINER_CLASS, PageHeader } from '@era/satellite-kit/ui';

export default function OnlineCheckInStaffPage() {
  const t = useTranslations('onlineCheckIn');
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    void fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        const row = data?.data && typeof data.data === 'object' ? data.data : data;
        setEnabled(row?.onlineCheckInEnabled === true);
      })
      .catch(() => setEnabled(false));
  }, []);

  return (
    <>
      <PageHeader title={t('staffTitle')} subtitle={t('staffSubtitle')} />
      <div className={`${CARD_CONTAINER_CLASS} max-w-2xl p-4 text-[0.8125rem] text-[#34495E]`}>
        {enabled === false ? <p>{t('moduleOff')}</p> : <p>{t('staffBody')}</p>}
      </div>
    </>
  );
}
