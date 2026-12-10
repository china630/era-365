'use client';

import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import { eraIntlMessageFallback, eraIntlOnError } from '@era/i18n-common';
import type { ReactNode } from 'react';

type Props = {
  locale: string;
  messages: AbstractIntlMessages;
  /** From `getTimeZone()` so SSR matches the request config (profile zone or Asia/Baku). */
  timeZone: string;
  children: ReactNode;
};

/**
 * Client intl boundary — must live in the app bundle (same next-intl module as useTranslations hooks).
 * This file is a client module, so next-intl does not fill `timeZone` from the request config.
 * Omitting it makes server `useTranslations` log `Error: ENVIRONMENT_FALLBACK`.
 */
export function HotelIntlProvider({ locale, messages, timeZone, children }: Props) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone={timeZone}
      onError={eraIntlOnError}
      getMessageFallback={eraIntlMessageFallback}
    >
      {children}
    </NextIntlClientProvider>
  );
}
