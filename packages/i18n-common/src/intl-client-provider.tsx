"use client";

import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { ReactNode } from "react";
import type { Locale } from "./locale";
import { eraIntlMessageFallback, eraIntlOnError } from "./intl-error-handlers";
import { ERA_INTL_TIME_ZONE } from "./intl-time-zone";

export type EraIntlClientProviderProps = {
  children: ReactNode;
  locale: Locale | string;
  messages: AbstractIntlMessages;
  /** Defaults to Asia/Baku. Pass a property zone when the server already resolved one. */
  timeZone?: string;
};

/**
 * Client-side next-intl provider with shared error handlers —
 * missing keys log a warning and render fallback text instead of crashing the app.
 */
export function EraIntlClientProvider({
  children,
  locale,
  messages,
  timeZone = ERA_INTL_TIME_ZONE,
}: EraIntlClientProviderProps) {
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
