"use client";

import { ERA_INTL_TIME_ZONE, eraIntlMessageFallback, eraIntlOnError } from "@era/i18n-common";
import {
  NextIntlClientProvider,
  type AbstractIntlMessages,
} from "next-intl";
import type { ReactNode } from "react";

/** Client boundary: safe onError/getMessageFallback (cannot pass from Server Components). */
export function IntlClientProvider({
  locale,
  messages,
  timeZone = ERA_INTL_TIME_ZONE,
  children,
}: {
  locale: string;
  messages: AbstractIntlMessages;
  /** Defaults to Asia/Baku. Pass a property zone when the server already resolved one. */
  timeZone?: string;
  children: ReactNode;
}) {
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
